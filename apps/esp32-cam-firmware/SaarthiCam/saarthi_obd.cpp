#include "saarthi_obd.h"

#include <BluetoothSerial.h>
#include <Preferences.h>

#include "saarthi_config.h"

namespace obd {

namespace {

BluetoothSerial bt;
Preferences store;
bool initialised = false;
bool lastExchangeTimedOut = false;
bool supported[256] = {};
int supportedCount = 0;
uint32_t lastProbeAt = 0;

// How the vehicle's ECUs talk; it decides how a fault-code reply is laid out.
enum class Bus : uint8_t { Unknown, Can, Legacy };
Bus bus = Bus::Unknown;

// Long enough for a slow ECU, short enough that a dead adapter does not hold
// up the loop.
constexpr uint32_t kReplyTimeoutMs = 900;
// The first request after ATSP0 makes the adapter try each OBD protocol in
// turn ("SEARCHING..."), which takes several seconds, and longer on the older
// buses. Cut short, the vehicle looked silent and no engine reading was ever
// asked for. Any byte sent while the search runs aborts it ("STOPPED"), so a
// search still running at this point is also waited out, as long again.
constexpr uint32_t kProtocolSearchTimeoutMs = 20000;
// An adapter stays powered, and reachable, with the ignition off, when the
// vehicle does not answer. Ask the vehicle again this often until it does.
constexpr uint32_t kReprobeMs = 30000;
// A Bluetooth search stalls Wi-Fi while it runs, so it is kept short and only
// used when the remembered adapter does not answer.
constexpr uint32_t kSearchMs = 10000;

constexpr uint8_t PID_ENGINE_LOAD = 0x04;
constexpr uint8_t PID_COOLANT = 0x05;
constexpr uint8_t PID_RPM = 0x0C;
constexpr uint8_t PID_INTAKE_TEMP = 0x0F;
constexpr uint8_t PID_MAF = 0x10;
constexpr uint8_t PID_THROTTLE = 0x11;
constexpr uint8_t PID_FUEL_LEVEL = 0x2F;
constexpr uint8_t PID_FUEL_RATE = 0x5E;
constexpr uint8_t PID_ODOMETER = 0xA6;

// Beyond any road vehicle; past it a fuel rate is a decode error.
constexpr float kMaxPlausibleFuelRate = 150.0f;
// Saarthi's plausibility bounds (TELEMETRY_BOUNDS in packages/shared). One value
// outside them makes Saarthi reject the whole reading, so such a value — a
// decode error, or an ECU's 0xFF for "not available" (215 C coolant) — is left
// out here and the rest of the reading still counts.
constexpr float kMaxPlausibleRpm = 9000.0f;
constexpr float kMinPlausibleCoolant = -40.0f;
constexpr float kMaxPlausibleCoolant = 200.0f;
constexpr float kMaxPlausibleOdometerKm = 5000000.0f;

#if SAARTHI_FUEL_IS_DIESEL
constexpr float kAirFuelRatio = 14.5f;
constexpr float kFuelGramsPerLitre = 835.0f;
#else
constexpr float kAirFuelRatio = 14.7f;
constexpr float kFuelGramsPerLitre = 745.0f;
#endif

// Every way an ELM327 says "nothing for you". Not "BUS INIT": on the older
// buses the first answer is "BUS INIT: ...OK" followed by the data, and a
// failed one ("BUS INIT: ...ERROR") is caught by "ERROR".
const char *const kNonAnswers[] = {"NO DATA", "STOPPED", "UNABLE TO CONNECT", "CAN ERROR", "ERROR",
                                   "?"};

String lettersAndDigits(const String &text) {
  String out;
  for (size_t i = 0; i < text.length(); ++i) {
    const char c = text[i];
    if (isalnum(static_cast<unsigned char>(c))) out += static_cast<char>(toupper(c));
  }
  return out;
}

bool isOurAdapter(const String &name) {
  const String wanted = lettersAndDigits(name);
  if (wanted.isEmpty()) return false;
  const String names = SAARTHI_OBD_NAMES;
  int from = 0;
  while (from <= static_cast<int>(names.length())) {
    int comma = names.indexOf(',', from);
    if (comma < 0) comma = names.length();
    if (lettersAndDigits(names.substring(from, comma)) == wanted) return true;
    from = comma + 1;
  }
  return false;
}

String hexOnly(const String &reply) {
  String out;
  for (size_t i = 0; i < reply.length(); ++i) {
    const char c = reply[i];
    if (isxdigit(static_cast<unsigned char>(c))) out += static_cast<char>(toupper(c));
  }
  return out;
}

bool allHex(const String &text) {
  if (text.isEmpty()) return false;
  for (size_t i = 0; i < text.length(); ++i) {
    if (!isxdigit(static_cast<unsigned char>(text[i]))) return false;
  }
  return true;
}

bool isNonAnswer(const String &reply) {
  String upper = reply;
  upper.toUpperCase();
  for (const char *marker : kNonAnswers) {
    if (upper.indexOf(marker) >= 0) return true;
  }
  return false;
}

// Send one command and read up to the adapter's `>` prompt — the only reliable
// end-of-reply marker an ELM327 offers. Each line of the reply (one per ECU
// that answered, or per frame of a long answer) ends with '\n'.
bool exchange(const char *command, uint32_t settleMs, String &reply,
              uint32_t timeoutMs = kReplyTimeoutMs) {
  while (bt.available()) bt.read();  // a late reply to the last question
  bt.print(command);
  bt.print('\r');
  if (settleMs > 0) delay(settleMs);

  reply = "";
  lastExchangeTimedOut = false;
  const uint32_t deadline = millis() + timeoutMs;
  while (static_cast<int32_t>(millis() - deadline) < 0) {
    if (!bt.available()) {
      delay(10);
      continue;
    }
    const char c = static_cast<char>(bt.read());
    if (c == '>') {
      reply.trim();
      return true;
    }
    reply += (c == '\r' || c == '\n') ? '\n' : c;
  }
  lastExchangeTimedOut = true;
  return false;
}

// Discard whatever the adapter still sends, up to its prompt.
void waitForPrompt(uint32_t timeoutMs) {
  const uint32_t deadline = millis() + timeoutMs;
  while (static_cast<int32_t>(millis() - deadline) < 0) {
    if (!bt.available()) {
      delay(10);
      continue;
    }
    if (bt.read() == '>') return;
  }
}

// The reply's next non-empty line, upper-cased and without spaces (so an
// adapter that ignores ATS0 still parses). False after the last line.
bool nextLine(const String &reply, int &from, String &line) {
  const int length = static_cast<int>(reply.length());
  while (from < length) {
    int end = reply.indexOf('\n', from);
    if (end < 0) end = length;
    line = reply.substring(from, end);
    from = end + 1;
    line.replace(" ", "");
    line.trim();
    line.toUpperCase();
    if (line.length() > 0) return true;
  }
  return false;
}

// One mode-01 request; returns how many data bytes arrived (0 = no answer).
int readPidRaw(uint8_t pid, uint8_t *bytes, int max, uint32_t timeoutMs = kReplyTimeoutMs) {
  char command[5];
  snprintf(command, sizeof(command), "01%02X", pid);
  String reply;
  if (!exchange(command, 0, reply, timeoutMs) || reply.isEmpty() || isNonAnswer(reply)) return 0;

  // Each ECU that answers sends a line of its own, echoing mode and PID
  // (41 0C …); other lines ("SEARCHING...") are the adapter talking. A support
  // mask is the union of every ECU's — the engine's may be the second line,
  // after the gearbox's — and a value is the first ECU's answer.
  char echo[5];
  snprintf(echo, sizeof(echo), "41%02X", pid);
  const bool supportMask = pid % 0x20 == 0;
  int count = 0;
  String line;
  for (int from = 0; nextLine(reply, from, line);) {
    const String hex = hexOnly(line);
    if (!hex.startsWith(echo)) continue;
    int got = 0;
    for (int i = 4; i + 1 < static_cast<int>(hex.length()) && got < max; i += 2, ++got) {
      const uint8_t value = static_cast<uint8_t>(strtoul(hex.substring(i, i + 2).c_str(), nullptr, 16));
      bytes[got] = supportMask && got < count ? bytes[got] | value : value;
    }
    if (!supportMask) return got;
    if (got > count) count = got;
  }
  return count;
}

int readPid(uint8_t pid, uint8_t *bytes, int max) {
  return supported[pid] ? readPidRaw(pid, bytes, max) : 0;
}

// Each support PID answers a 32-bit mask for the next 32 PIDs; its last bit
// says whether the following block is worth asking about. The first request
// may set off the adapter's protocol search, so it alone gets the long wait.
void probeSupportedPids() {
  memset(supported, 0, sizeof(supported));
  for (int base = 0x00; base <= 0xA0; base += 0x20) {
    uint8_t mask[4];
    const uint32_t timeoutMs = base == 0x00 ? kProtocolSearchTimeoutMs : kReplyTimeoutMs;
    const int got = readPidRaw(static_cast<uint8_t>(base), mask, 4, timeoutMs);
    // Let a search still running finish rather than abort it with the next
    // command; the next probe then finds the protocol already chosen.
    if (base == 0x00 && lastExchangeTimedOut) waitForPrompt(kProtocolSearchTimeoutMs);
    if (got < 4) break;
    for (int offset = 1; offset <= 32; ++offset) {
      const int bit = offset - 1;
      if (mask[bit / 8] & (0x80 >> (bit % 8))) supported[base + offset] = true;
    }
    if (!supported[base + 0x20]) break;
  }
}

// The protocol the adapter settled on, once a request has made it search.
// ATDPN answers "A6" (found automatically) or "6": 1-5 are the older buses,
// 6-9 and B-C are CAN. Anything else leaves fault codes unread.
Bus detectBus() {
  String reply;
  if (!exchange("ATDPN", 0, reply)) return Bus::Unknown;
  const String id = lettersAndDigits(reply);
  if (id.isEmpty()) return Bus::Unknown;
  const char protocol = id[id.length() - 1];
  if (protocol >= '1' && protocol <= '5') return Bus::Legacy;
  if ((protocol >= '6' && protocol <= '9') || protocol == 'B' || protocol == 'C') return Bus::Can;
  return Bus::Unknown;
}

// Which PIDs the vehicle answers, and on which bus. Zero when it does not
// answer at all (ignition off, or the ECU still waking); readAll() asks again.
int probeVehicle() {
  lastProbeAt = millis();
  probeSupportedPids();
  supportedCount = 0;
  for (bool pid : supported) supportedCount += pid ? 1 : 0;
  bus = supportedCount > 0 ? detectBus() : Bus::Unknown;
  if (supportedCount > 0) {
    Serial.printf("[obd] The vehicle answers %d PIDs on %s\n", supportedCount,
                  bus == Bus::Can ? "CAN" : bus == Bus::Legacy ? "a pre-CAN bus" : "an unknown bus");
  } else {
    Serial.printf("[obd] The vehicle is not answering (ignition off?); asking again every %u s\n",
                  static_cast<unsigned>(kReprobeMs / 1000));
  }
  return supportedCount;
}

// Reset, then silence echo, linefeeds, spaces and headers so a reply is plain
// hex, then let the adapter find the vehicle's protocol itself.
bool initialiseAdapter() {
  bus = Bus::Unknown;
  supportedCount = 0;
  struct Step {
    const char *command;
    uint32_t settleMs;
  };
  const Step steps[] = {{"ATZ", 1200}, {"ATE0", 200}, {"ATL0", 200},
                        {"ATS0", 200}, {"ATH0", 200}, {"ATSP0", 400}};
  for (const Step &step : steps) {
    String reply;
    if (!exchange(step.command, step.settleMs, reply)) {
      Serial.printf("[obd] %s timed out\n", step.command);
      return false;
    }
    // ATZ answers with its banner; everything after must say OK.
    if (strcmp(step.command, "ATZ") != 0 && reply.indexOf("OK") < 0) {
      Serial.printf("[obd] %s refused: %s\n", step.command, reply.c_str());
      return false;
    }
  }

  Serial.println("[obd] Adapter ready");
  probeVehicle();
  return true;
}

// The value, or NAN when it is outside [min, max].
float plausible(float value, float min, float max) {
  return value >= min && value <= max ? value : NAN;
}

// One VIN message's data bytes, as hex → the VIN, or "" if it is not a whole,
// valid one: seventeen digits and capitals other than I, O and Q.
String vinFromHex(const String &hex) {
  String vin;
  for (int i = 0; i + 1 < static_cast<int>(hex.length()); i += 2) {
    const char c = static_cast<char>(strtoul(hex.substring(i, i + 2).c_str(), nullptr, 16));
    if (c == 0) continue;  // some ECUs left-pad the first frame with nulls
    if (!isdigit(static_cast<unsigned char>(c)) && !(c >= 'A' && c <= 'Z')) return String();
    if (c == 'I' || c == 'O' || c == 'Q') return String();
    vin += c;
  }
  return vin.length() == 17 ? vin : String();
}

uint16_t word(const uint8_t *bytes) {
  return static_cast<uint16_t>(bytes[0]) << 8 | bytes[1];
}

// The codes in one ECU's mode-03 answer ("43…"), appended to `codes`. On CAN
// the byte after 43 says how many codes follow; the older buses send three
// codes a line, padded with 0000.
void decodeFaultMessage(const String &message, String *codes, int max, int &count) {
  if (!message.startsWith("43")) return;
  int at = 2;
  int remaining = 3;
  if (bus == Bus::Can) {
    if (message.length() < 4) return;
    remaining = static_cast<int>(strtoul(message.substring(2, 4).c_str(), nullptr, 16));
    at = 4;
  }

  // Two bytes per code: the top two bits pick P, C, B or U.
  const char letters[] = {'P', 'C', 'B', 'U'};
  for (; remaining > 0 && at + 4 <= static_cast<int>(message.length()) && count < max;
       at += 4, --remaining) {
    const uint16_t value =
        static_cast<uint16_t>(strtoul(message.substring(at, at + 4).c_str(), nullptr, 16));
    if (value == 0) continue;
    char code[6];
    snprintf(code, sizeof(code), "%c%04X", letters[(value >> 14) & 0x03], value & 0x3FFF);
    codes[count++] = code;
  }
}

}  // namespace

void begin() {
  store.begin("saarthi-obd", false);
  // Cheap ELM327 clones pair with a fixed PIN rather than Secure Simple Pairing.
  bt.setPin(SAARTHI_OBD_PIN);
  if (!bt.begin("SaarthiCam", true)) Serial.println("[obd] Bluetooth failed to start");
}

bool connected() {
  return initialised && bt.connected();
}

bool connect() {
  if (connected()) return true;
  initialised = false;

  // The adapter found last time, by address: no search, so Wi-Fi is barely
  // disturbed. A search only when that fails (first boot, or a new adapter).
  const String remembered = store.getString("address", "");
  bool linked = remembered.length() > 0 && static_cast<bool>(bt.connect(BTAddress(remembered)));

  if (!linked) {
    Serial.println("[obd] Searching for the OBD adapter...");
    const auto found = bt.discover(kSearchMs);
    for (const auto &device : found) {
      if (!isOurAdapter(device.name)) continue;
      Serial.printf("[obd] Found %s (%s)\n", device.name.c_str(), device.address.toString().c_str());
      if (bt.connect(device.address)) {
        store.putString("address", device.address.toString());
        linked = true;
      }
      break;
    }
  }

  if (!linked) {
    Serial.println("[obd] Adapter not reachable (is the car's ignition on?)");
    return false;
  }
  if (!initialiseAdapter()) {
    bt.disconnect();
    return false;
  }
  initialised = true;
  return true;
}

void disconnect() {
  initialised = false;
  bt.disconnect();
}

bool vehicleAnswering() {
  return connected() && supportedCount > 0;
}

bool readAll(Readings &out) {
  uint8_t b[8];
  if (supportedCount == 0 && millis() - lastProbeAt >= kReprobeMs) probeVehicle();

  if (readPid(PID_RPM, b, 8) >= 2) out.rpm = plausible(word(b) / 4.0f, 0.0f, kMaxPlausibleRpm);
  if (readPid(PID_ENGINE_LOAD, b, 8) >= 1) out.engineLoad = b[0] * 100.0f / 255.0f;
  // Temperatures carry a 40-degree offset so one unsigned byte reaches below zero.
  if (readPid(PID_COOLANT, b, 8) >= 1) {
    out.coolantTemperature = plausible(b[0] - 40.0f, kMinPlausibleCoolant, kMaxPlausibleCoolant);
  }
  if (readPid(PID_INTAKE_TEMP, b, 8) >= 1) out.intakeTemperature = b[0] - 40.0f;
  if (readPid(PID_FUEL_LEVEL, b, 8) >= 1) out.fuelLevel = b[0] * 100.0f / 255.0f;
  if (readPid(PID_THROTTLE, b, 8) >= 1) out.throttlePosition = b[0] * 100.0f / 255.0f;

  // Fuel rate: directly where the car reports it, otherwise from air flow —
  // an engine burns a near-fixed mass of air per unit of fuel.
  if (readPid(PID_FUEL_RATE, b, 8) >= 2) {
    out.fuelRate = plausible(word(b) / 20.0f, 0.0f, kMaxPlausibleFuelRate);
  } else if (readPid(PID_MAF, b, 8) >= 2) {
    const float gramsPerSecond = word(b) / 100.0f;
    const float litresPerHour = gramsPerSecond * 3600.0f / (kAirFuelRatio * kFuelGramsPerLitre);
    if (gramsPerSecond > 0 && litresPerHour < kMaxPlausibleFuelRate) out.fuelRate = litresPerHour;
  }

  // Tenths of a kilometre, four bytes. Only newer vehicles answer.
  if (readPid(PID_ODOMETER, b, 8) >= 4) {
    const uint32_t tenths = static_cast<uint32_t>(b[0]) << 24 | static_cast<uint32_t>(b[1]) << 16 |
                            static_cast<uint32_t>(b[2]) << 8 | b[3];
    out.odometerKm = plausible(tenths / 10.0f, 0.0f, kMaxPlausibleOdometerKm);
  }

  // The adapter measures its own supply — the battery — with no PID needed.
  String volts;
  if (exchange("ATRV", 120, volts)) {
    volts.replace("V", "");
    volts.trim();
    const float value = volts.toFloat();
    if (value >= 6.0f && value <= 32.0f) out.batteryVoltage = value;
  }

  return bt.connected();
}

int readFaultCodes(String *codes, int max) {
  // Without the bus the reply cannot be split into codes safely, and a wrong
  // code is worse than none.
  if (bus == Bus::Unknown) return 0;
  String reply;
  if (!exchange("03", 300, reply) || reply.isEmpty() || isNonAnswer(reply)) return 0;

  // A CAN answer too long for one frame comes as a byte count ("00A") and then
  // numbered lines ("0:4304…", "1:…"), joined back up here. Any other line
  // ("SEARCHING...") is the adapter talking, not the vehicle.
  int count = 0;
  String joined;
  int joinedBytes = 0;
  auto flushJoined = [&]() {
    if (joinedBytes > 0) {
      decodeFaultMessage(joined.substring(0, joinedBytes * 2), codes, max, count);
    }
    joined = "";
    joinedBytes = 0;
  };

  String line;
  for (int from = 0; nextLine(reply, from, line);) {
    if (line.length() == 3 && allHex(line)) {
      flushJoined();
      joinedBytes = static_cast<int>(strtoul(line.c_str(), nullptr, 16));
    } else if (line.length() > 2 && isxdigit(static_cast<unsigned char>(line[0])) &&
               line[1] == ':' && allHex(line.substring(2))) {
      if (joinedBytes > 0) joined += line.substring(2);
    } else if (allHex(line)) {
      flushJoined();
      decodeFaultMessage(line, codes, max, count);
    }
  }
  flushJoined();
  return count;
}

String readVin() {
  String reply;
  if (!exchange("0902", 400, reply) || reply.isEmpty() || isNonAnswer(reply)) return String();

  // On CAN a VIN spans several frames: a byte count ("014"), then numbered
  // lines ("0:490201…", "1:…") of which only the first starts with mode, PID
  // and item count (49 02 01). The older buses send five lines of four bytes,
  // each starting with 49 02 and its line number. When more than one ECU
  // answers, a new count or a new 49 02 01 line starts the next one's VIN.
  // (Joining all the raw hex, as this once did, read the count and the line
  // numbers as VIN characters.)
  String message;
  String line;
  for (int from = 0; nextLine(reply, from, line);) {
    const bool canCount = line.length() == 3 && allHex(line);
    if (line.length() > 2 && isxdigit(static_cast<unsigned char>(line[0])) && line[1] == ':') {
      line = line.substring(2);  // CAN line number
    }
    if (!canCount && !allHex(line)) continue;  // the adapter talking ("SEARCHING...")

    const bool firstLine = !canCount && line.startsWith("490201");
    if (canCount || (firstLine && message.length() > 0)) {
      const String vin = vinFromHex(message);
      if (vin.length() > 0) return vin;
      message = "";
    }
    if (canCount) continue;
    // A VIN never contains I (0x49), so a data line cannot start with 49.
    if (line.startsWith("4902")) line = line.substring(6);
    message += line;
  }
  return vinFromHex(message);
}

}  // namespace obd
