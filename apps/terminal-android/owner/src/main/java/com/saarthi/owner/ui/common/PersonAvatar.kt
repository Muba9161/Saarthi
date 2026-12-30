package com.saarthi.owner.ui.common

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import com.saarthi.design.Avatar

/** A person's own photo from their profile, and their initials until it has loaded or when there is none. */
@Composable
fun PersonAvatar(
    name: String,
    size: Dp,
    photoUrl: String?,
    background: Color,
    ink: Color,
    modifier: Modifier = Modifier,
) = Avatar(name, size, modifier, background = background, ink = ink, photo = rememberRemoteImage(photoUrl, size))
