package com.saarthi.design

import androidx.annotation.DrawableRes

/**
 * The picture that stands for a vehicle type, cut out so it sits on any ground.
 *
 * One picture for each kind of vehicle Vahak is for. A stored type with no
 * picture of its own takes the nearest one, and an unknown one is a car, the
 * plainest vehicle there is.
 */
@DrawableRes
fun vehiclePicture(type: String?): Int = when (type?.trim()?.uppercase()) {
    "SCOOTER", "E_SCOOTER", "MOPED" -> R.drawable.vehicle_scooter
    "MOTORCYCLE", "BIKE", "E_BIKE", "TWO_WHEELER" -> R.drawable.vehicle_bike
    "AUTO_RICKSHAW", "E_RICKSHAW", "CARGO_THREE_WHEELER", "THREE_WHEELER" -> R.drawable.vehicle_auto
    "TAXI", "SEDAN", "LUXURY" -> R.drawable.vehicle_taxi
    "SUV", "COMPACT_SUV", "MUV" -> R.drawable.vehicle_suv
    "VAN", "PASSENGER_VAN", "CARGO_VAN", "TEMPO", "TEMPO_TRAVELLER", "MINI_BUS" -> R.drawable.vehicle_van
    "BUS", "STANDARD_BUS", "COACH", "SLEEPER_BUS", "SCHOOL_BUS" -> R.drawable.vehicle_bus
    "TRUCK", "OPEN_BODY", "CLOSED_CONTAINER", "TIPPER", "TRAILER", "TANKER", "FLATBED",
    "REFRIGERATED", "MINI_TRUCK", "MULTI_AXLE", "PICKUP",
    -> R.drawable.vehicle_truck
    else -> R.drawable.vehicle_car
}
