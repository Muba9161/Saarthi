package com.saarthi.design

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.TextUnit

/**
 * One line that gets smaller rather than losing its end, down to [smallest]:
 * a number plate or a button's words, in any language and on a narrow phone.
 */
@Composable
internal fun FitText(
    text: String,
    style: TextStyle,
    color: Color,
    smallest: TextUnit,
    modifier: Modifier = Modifier,
) {
    var size by remember(text, style) { mutableStateOf(style.fontSize) }
    Text(
        text,
        modifier = modifier,
        style = style.copy(fontSize = size),
        color = color,
        maxLines = 1,
        softWrap = false,
        overflow = TextOverflow.Ellipsis,
        // An ellipsis makes the text fit its width, so only hasVisualOverflow tells that something was cut.
        onTextLayout = { if (it.hasVisualOverflow && size > smallest) size *= 0.92f },
    )
}
