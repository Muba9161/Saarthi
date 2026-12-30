package com.saarthi.design

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.saarthi.design.R

/**
 * The glow ring a focused field wears: `box-shadow: 0 0 0 4px glow`.
 *
 * Drawn outside the field's own bounds, which is what makes it read as focus
 * rather than as a thicker border.
 */
private fun Modifier.focusGlow(show: Boolean, color: Color, radius: Dp, spread: Dp = 4.dp): Modifier =
    if (!show) this else drawBehind {
        val grow = spread.toPx()
        drawRoundRect(
            color = color,
            topLeft = Offset(-grow, -grow),
            size = Size(size.width + grow * 2, size.height + grow * 2),
            cornerRadius = CornerRadius(radius.toPx() + grow),
        )
    }

/** The sunk box every field is typed in: a hairline at rest, the accent and a glow when it is the one being typed in. */
@Composable
private fun Modifier.fieldBox(active: Boolean, error: Boolean, valid: Boolean, radius: Dp): Modifier {
    val c = Saarthi.colors
    val shape = RoundedCornerShape(radius)
    val edge = when {
        error -> c.danger
        active -> c.primary
        valid -> c.success.copy(alpha = 0.55f)
        else -> c.input
    }
    return this
        .focusGlow(active || error, if (error) c.dangerBg else c.glow, radius)
        .clip(shape)
        .background(c.field)
        .border(if (active || error) 1.6.dp else 1.2.dp, edge, shape)
}

/**
 * The design's field: a sunk box with its own label inside the top.
 *
 * [valid] edges it green and ticks it, for a field checked as it is typed.
 */
@Composable
fun SaarthiField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: String? = null,
    leading: String? = null,
    placeholder: String? = null,
    supporting: String? = null,
    error: Boolean = false,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    textStyle: TextStyle = SType.field,
    height: Dp = 64.dp,
    radius: Dp = 18.dp,
    enabled: Boolean = true,
    focus: FocusRequester? = null,
    prefix: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    valid: Boolean = false,
) {
    val c = Saarthi.colors
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = if (focus != null) Modifier.focusRequester(focus) else Modifier,
            enabled = enabled,
            singleLine = true,
            textStyle = textStyle.copy(color = c.fg),
            cursorBrush = SolidColor(c.primary),
            keyboardOptions = keyboardOptions,
            keyboardActions = keyboardActions,
            visualTransformation = visualTransformation,
            interactionSource = interaction,
            decorationBox = { inner ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .heightIn(min = height)
                        .fieldBox(focused, error, valid, radius)
                        .padding(start = if (prefix != null) 10.dp else 16.dp, end = if (trailing != null) 8.dp else 16.dp, top = 9.dp, bottom = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(13.dp),
                ) {
                    prefix?.invoke()
                    leading?.let { LineIcon(it, size = 21.dp, color = if (focused) c.primary else c.muted, stroke = 1.8f) }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        label?.let {
                            Text(it, style = SType.fieldLabel, color = if (error) c.danger else c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Box(contentAlignment = Alignment.CenterStart) {
                            if (value.isEmpty() && placeholder != null) {
                                Text(placeholder, style = textStyle, color = c.subtle, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            inner()
                        }
                    }
                    when {
                        trailing != null -> trailing()
                        valid -> LineIcon(Lucide.check, size = 21.dp, color = c.success, stroke = 2.2f)
                    }
                }
            },
        )
        supporting?.let {
            Text(it, style = SType.small, color = if (error) c.danger else c.muted, modifier = Modifier.padding(horizontal = 4.dp))
        }
    }
}

/** A password field whose eye button shows and hides what was typed. */
@Composable
fun PasswordField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    /** Null when the caller draws its own label row, such as one with "Forgot password?". */
    label: String? = stringResource(R.string.field_password),
    supporting: String? = null,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    focus: FocusRequester? = null,
) {
    var shown by remember { mutableStateOf(false) }
    val c = Saarthi.colors
    SaarthiField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier,
        label = label,
        leading = Lucide.lock,
        supporting = supporting,
        focus = focus,
        keyboardOptions = keyboardOptions,
        keyboardActions = keyboardActions,
        visualTransformation = if (shown) VisualTransformation.None else PasswordVisualTransformation(),
        textStyle = if (shown) SType.field else SType.field.copy(letterSpacing = 0.12.em),
        trailing = {
            CircleButton(
                path = if (shown) Lucide.eyeOff else Lucide.eye,
                description = stringResource(if (shown) R.string.password_hide else R.string.password_show),
                onClick = { shown = !shown },
                background = Color.Transparent,
                ink = c.muted,
                elevated = false,
                iconSize = 20.dp,
                stroke = 2f,
            )
        },
    )
}

/**
 * The "+91" at the head of a mobile-number field — the country code every
 * number is typed without. Pass it as [SaarthiField]'s `prefix`.
 */
@Composable
fun MobilePrefix() {
    val c = Saarthi.colors
    Box(
        Modifier
            .height(42.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(c.sunken)
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text("+91", style = SType.bodyStrong.copy(fontSize = 16.sp), color = c.fg)
    }
}

/**
 * The number-plate input: white plate, black edge, blue IND strip.
 *
 * Drawn as the real thing so a driver copying a registration off the truck in
 * front of them is comparing like with like.
 */
@Composable
fun PlateField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "DL 01 AB 1234",
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    /** Shows a "Scan" button beside the label that reads the plate with the camera. */
    onScan: (() -> Unit)? = null,
) {
    val c = Saarthi.colors
    val shape = RoundedCornerShape(14.dp)
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(
                stringResource(R.string.field_vehicle_number),
                style = SType.fieldLabel,
                color = c.muted,
                modifier = Modifier.weight(1f),
            )
            if (onScan != null) ScanPlateButton(onScan)
        }
        Row(
            Modifier
                .fillMaxWidth()
                .height(76.dp)
                .focusGlow(true, Color.White, 14.dp, spread = 3.dp)
                .focusGlow(true, Color(0xFF18181B), 14.dp, spread = 1.5.dp)
                .clip(shape)
                .background(Color.White),
        ) {
            Box(
                Modifier
                    .width(38.dp)
                    .fillMaxHeight()
                    .background(Color(0xFF1E3A8A))
                    .padding(bottom = 8.dp),
                contentAlignment = Alignment.BottomCenter,
            ) {
                Text("IND", style = SType.microStrong.copy(fontWeight = FontWeight.Bold), color = Color.White)
            }
            BasicTextField(
                value = value,
                onValueChange = { onValueChange(it.uppercase()) },
                singleLine = true,
                textStyle = SType.plate(28.sp).copy(color = Color(0xFF18181B), textAlign = TextAlign.Center),
                cursorBrush = SolidColor(Color(0xFF18181B)),
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Characters,
                    autoCorrectEnabled = false,
                    imeAction = androidx.compose.ui.text.input.ImeAction.Done,
                ),
                keyboardActions = keyboardActions,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight(),
                decorationBox = { inner ->
                    Box(Modifier.fillMaxWidth().fillMaxHeight(), contentAlignment = Alignment.Center) {
                        if (value.isEmpty()) {
                            Text(
                                placeholder,
                                style = SType.plate(28.sp),
                                color = Color(0xFFB4B4BC),
                                textAlign = TextAlign.Center,
                            )
                        }
                        inner()
                    }
                },
            )
        }
    }
}

/**
 * The plate field's "Scan" pill: a camera and a word, soft primary.
 *
 * Drawn 34 tall to sit beside the label without pushing the plate down, inside
 * a 44-tall target so a thumb still finds it.
 */
@Composable
private fun ScanPlateButton(onClick: () -> Unit) {
    val c = Saarthi.colors
    Box(
        Modifier
            .defaultMinSize(minHeight = 44.dp)
            .pressable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            Modifier
                .height(34.dp)
                .clip(CircleShape)
                .background(c.primarySoft)
                .padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            LineIcon(Lucide.camera, size = 16.dp, color = c.primary)
            Text(stringResource(R.string.plate_scan_action), style = SType.smallStrong, color = c.primary)
        }
    }
}

/** The field forms are made of, two to a row where they fit: its label inside, figures a little bolder. */
@Composable
fun CompactField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    textStyle: TextStyle = SType.field.copy(fontWeight = FontWeight.SemiBold),
) = SaarthiField(
    value = value,
    onValueChange = onValueChange,
    modifier = modifier,
    label = label,
    placeholder = placeholder,
    keyboardOptions = keyboardOptions,
    textStyle = textStyle,
)

/** A multi-line box for notes and problem reports. */
@Composable
fun NotesField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    background: Color = Saarthi.colors.field,
    border: Color = Saarthi.colors.input,
    ink: Color = Saarthi.colors.fg,
    labelColor: Color = Saarthi.colors.muted,
    minHeight: Dp = 104.dp,
    placeholder: String? = null,
) {
    val shape = RoundedCornerShape(18.dp)
    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.fillMaxWidth(),
        textStyle = SType.lead.copy(color = ink),
        cursorBrush = SolidColor(Saarthi.colors.primary),
        decorationBox = { inner ->
            Column(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = minHeight)
                    .clip(shape)
                    .background(background)
                    .border(1.2.dp, border, shape)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(label, style = SType.fieldLabel, color = labelColor)
                Box {
                    if (value.isEmpty() && placeholder != null) {
                        Text(placeholder, style = SType.lead, color = labelColor.copy(alpha = 0.75f))
                    }
                    inner()
                }
            }
        },
    )
}
