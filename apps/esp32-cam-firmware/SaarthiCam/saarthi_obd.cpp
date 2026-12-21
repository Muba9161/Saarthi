#include "saarthi_obd.h"

#include <BluetoothSerial.h>
#include <Preferences.h>

#include "saarthi_config.h"

namespace obd {

namespace {

BluetoothSerial bt;
Preferences store;
bool initialised = false;
bool supported[256] = {};

// How the vehicle's ECUs talk; it decides how a fault-code reply is laid out.
enum class Bus : uint8_t { Unknown, Can, Legacy };
Bus bus = Bus::Unknown;

// Long enough for a slow protocol negotiation, short enough that a dead
// adapter does not hold up the loop.
constexpr uint32_t kReplyTimeoutMs = 900;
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

#if SAARTHI_FUEL_IS_DIESEL
constexpr float kAirFuelRatio = 14.5f;
constexpr float kFuelGramsPerLitre = 835.0f;
#else
constexpr float kAirFuelRatio = 14.7f;
constexpr float kFuelGramsPerLitre = 745.0f;
#endif

// Every way an ELM327 says "nothing for you".
const char *const kNonAnswers[] = {"NO DATA", "STOPPED", "UNABLE TO CONNECT", "CAN ERROR",
                                   "BUS INIT", "ERROR", "?"};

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
// end-of-reply marker an ELM327 offers.
bool exchange(const char *command, uint32_t settleMs, String &reply) {
  while (bt.available()) bt.read();  // a late reply to the last question
  bt.print(command);
  bt.print('\r');
  if (settleMs > 0) delay(settleMs);

  reply = "";
  const uint32_t deadline = millis() + kReplyTimeoutMs;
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
    reply += (c == '\r' || c == '\n') ? ' ' : c;
  }
  return false;
}

// One mode-01 request; returns how many data bytes arrived (0 = no answer).
int readPidRaw(uint8_t pid, uint8_t *bytes, int max) {
  char command[5];
  snprintf(command, sizeof(command), "01%02X", pid);
  String reply;
  if (!exchange(command, 0, reply) || reply.isEmpty() || isNonAnswer(reply)) return 0;

  // The reply echoes mode and PID (41 0C …); anything else answers another question.
  const String hex = hexOnly(reply);
  char echo[5];
  snprintf(echo, sizeof(echo), "41%02X", pid);
  const int start = hex.indexOf(echo);
  if (start < 0) return 0;

  int count = 0;
  for (int i = start + 4; i + 1 < static_cast<int>(hex.length()) && count < max; i += 2) {
    bytes[count++] = static_cast<uint8_t>(strtoul(hex.substring(i, i + 2).c_str(), nullptr, 16));
  }
  return count;
}

int readPid(uint8_t pid, uint8_t *bytes, int max) {
  return supported[pid] ? readPidRaw(pid, bytes, max) : 0;
}

// Each support PID answers a 32-bit mask for the next 32 PIDs; its last bit
// says whether the following block is worth asking about.
void probeSupportedPids() {
  memset(supported, 0, sizeof(supported));
  for (int base = 0x00; base <= 0xA0; base += 0x20) {
    uint8_t mask[4];
    if (readPidRaw(static_cast<uint8_t>(base), mask, 4) < 4) break;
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

// Reset, then silence echo, linefeeds, spaces and headers so a reply is plain
// hex, then let the adapter find the vehicle's protocol itself.
bool initialiseAdapter() {
  bus = Bus::Unknown;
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

  probeSupportedPids();
  bus = detectBus();
  int count = 0;
  for (bool pid : supported) count += pid ? 1 : 0;
  Serial.printf("[obd] Adapter ready; the vehicle answers %d PIDs on %s\n", count,
                bus == Bus::Can ? "CAN" : bus == Bus::Legacy ? "a pre-CAN bus" : "an unknown bus");
  return true;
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

bool readAll(Readings &out) {
  uint8_t b[8];

  if (readPid(PID_RPM, b, 8) >= 2) out.rpm = word(b) / 4.0f;
  if (readPid(PID_ENGINE_LOAD, b, 8) >= 1) out.engineLoad = b[0] * 100.0f / 255.0f;
  // Temperatures carry a 40-degree offset so one unsigned byte reaches below zero.
  if (readPid(PID_COOLANT, b, 8) >= 1) out.coolantTemperature = b[0] - 40.0f;
  if (readPid(PID_INTAKE_TEMP, b, 8) >= 1) out.intakeTemperature = b[0] - 40.0f;
  if (readPid(PID_FUEL_LEVEL, b, 8) >= 1) out.fuelLevel = b[0] * 100.0f / 255.0f;
  if (readPid(PID_THROTTLE, b, 8) >= 1) out.throttlePosition = b[0] * 100.0f / 255.0f;

  // Fuel rate: directly where the car reports it, otherwise from air flow —
  // an engine burns a near-fixed mass of air per unit of fuel.
  if (readPid(PID_FUEL_RATE, b, 8) >= 2) {
    out.fuelRate = word(b) / 20.0f;
  } else if (readPid(PID_MAF, b, 8) >= 2) {
    const float gramsPerSecond = word(b) / 100.0f;
    const float litresPerHour = gramsPerSecond * 3600.0f / (kAirFuelRatio * kFuelGramsPerLitre);
    if (gramsPerSecond > 0 && litresPerHour < kMaxPlausibleFuelRate) out.fuelRate = litresPerHour;
  }

  // Tenths of a kilometre, four bytes. Only newer vehicles answer.
  if (readPid(PID_ODOMETER, b, 8) >= 4) {
    const uint32_t tenths = static_cast<uint32_t>(b[0]) << 24 | static_cast<uint32_t>(b[1]) << 16 |
                            static_cast<uint32_t>(b[2]) << 8 | b[3];
    out.odometerKm = tenths / 10.0f;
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

  // exchange() turned each line break into a space and spaces are off, so each
  // word is one line. A CAN answer too long for one frame comes as a byte count
  // ("00A") and then numbered lines ("0:4304…", "1:…"), joined back up here.
  // Any other word ("SEARCHING...") is the adapter talking, not the vehicle.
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

  const int length = static_cast<int>(reply.length());
  for (int from = 0; from < length;) {
    int space = reply.indexOf(' ', from);
    if (space < 0) space = length;
    String line = reply.substring(from, space);
    from = space + 1;
    line.toUpperCase();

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

  // Strip each "4902xx" frame header; what remains is the VIN's ASCII bytes.
  const String hex = hexOnly(reply);
  String body;
  for (int i = 0; i < static_cast<int>(hex.length());) {
    if (i + 6 <= static_cast<int>(hex.length()) && hex.startsWith("4902", i)) {
      i += 6;
      continue;
    }
    body += hex[i++];
  }

  String vin;
  for (int i = 0; i + 1 < static_cast<int>(body.length()); i += 2) {
    const char c = static_cast<char>(strtoul(body.substring(i, i + 2).c_str(), nullptr, 16));
    // Some ECUs left-pad the first frame with nulls.
    if (c >= 0x20 && c <= 0x7E) vin += c;
  }
  vin.trim();
  // A VIN is seventeen characters; a partial one is worse than none.
  return vin.length() == 17 ? vin : String();
}

}  // namespace obd
