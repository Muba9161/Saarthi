package com.saarthi.owner.ui.payments

import androidx.core.content.FileProvider

/**
 * Hands one chosen app one chosen file: a receipt, a paper, a photo to fill in.
 *
 * A class of its own only because the driver's side declares a provider too, and
 * Android tells providers apart by their class.
 */
class ReceiptFiles : FileProvider()
