package com.saarthi.owner

import android.app.Activity
import android.app.Application
import android.content.Context
import com.saarthi.owner.data.OwnerPreferences
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.festive.FestiveApi
import com.saarthi.owner.festive.FestiveStore
import com.saarthi.owner.network.AlertsApi
import com.saarthi.owner.network.AssistantApi
import com.saarthi.owner.network.CamerasApi
import com.saarthi.owner.network.CommerceApi
import com.saarthi.owner.network.HandoverApi
import com.saarthi.owner.network.LiveRidesApi
import com.saarthi.owner.network.NewsApi
import com.saarthi.owner.network.AssociationApi
import com.saarthi.owner.network.DriversApi
import com.saarthi.owner.network.DrivingApi
import com.saarthi.owner.network.FleetApi
import com.saarthi.owner.network.MaterialsApi
import com.saarthi.owner.network.OrdersApi
import com.saarthi.owner.network.OwnerApi
import com.saarthi.owner.network.PapersApi
import com.saarthi.owner.network.PreferencesApi
import com.saarthi.owner.network.SharingApi
import com.saarthi.owner.network.PaymentsApi
import com.saarthi.owner.network.PlacesApi
import com.saarthi.owner.push.Push
import com.saarthi.phone.PhonePreferences
import com.saarthi.owner.network.RequirementsApi
import com.saarthi.owner.network.ReturnLoadsApi
import com.saarthi.owner.network.SosApi
import com.saarthi.owner.network.TravelApi
import com.saarthi.owner.network.TravelPackagesApi
import com.saarthi.owner.network.TripsApi
import com.saarthi.owner.network.VehiclesApi
import com.saarthi.owner.network.TollApi
import com.saarthi.owner.network.ServicingApi
import com.saarthi.owner.network.LoansApi
import com.saarthi.owner.network.FuelApi

/** What the build decided and the owner's side needs to know. A library has no build settings of its own. */
class OwnerBuild(
    val apiUrl: String,
    val versionName: String,
    val mapStyleUrl: String,
    val mapStyleUrlLight: String,
    /** The Firebase project pushes come through, or null in a build that names none: push is simply off. */
    val firebase: Push.Project?,
    /** The screen a notification opens. */
    val mainActivity: Class<out Activity>,
)

/**
 * The owner's side of Vahak: the few long-lived objects behind an owner's
 * screens, made once by the application and shared by every one of them.
 */
class OwnerApp(application: Application, val build: OwnerBuild) {

    val session = SessionStore(application)

    /** What only the owner's side remembers on this phone. */
    val preferences = OwnerPreferences(application)

    /** Appearance, App lock and festive looks: the phone's own, whoever is signed in. */
    val phone: PhonePreferences = PhonePreferences.from(application)

    val api = OwnerApi(build.apiUrl, build.versionName, session)
    val fleet = FleetApi(api)
    val alerts = AlertsApi(api)
    val vehicles = VehiclesApi(api)
    val cameras = CamerasApi(api)
    val drivers = DriversApi(api)
    val payments = PaymentsApi(api)
    val trips = TripsApi(api)
    val requirements = RequirementsApi(api)
    val orders = OrdersApi(api)
    val returnLoads = ReturnLoadsApi(api)
    val sos = SosApi(api)
    val places = PlacesApi(application, build.versionName)
    val materials = MaterialsApi(api)
    val travel = TravelApi(api)
    val association = AssociationApi(api)
    val papers = PapersApi(api)
    val sharing = SharingApi(api)
    val viewPreferences = PreferencesApi(api)
    val assistant = AssistantApi(api)
    val commerce = CommerceApi(api)
    val handover = HandoverApi(api)
    val fuel = FuelApi(api)
    val servicing = ServicingApi(api)
    val loans = LoansApi(api)
    val toll = TollApi(api)
    val travelPackages = TravelPackagesApi(api)
    val driving = DrivingApi(api)
    val liveRides = LiveRidesApi(api)
    val news = NewsApi(api)

    /** Today's festival, if any, and whether this person wants it shown. */
    val festive = FestiveStore(FestiveApi(api), preferences, phone, session)

    companion object {
        /** The owner's side, from any context in the app. */
        fun from(context: Context): OwnerApp = (context.applicationContext as OwnerHost).owner
    }
}

/** The application, as the owner's side needs it: the thing that holds [OwnerApp]. */
interface OwnerHost {
    val owner: OwnerApp
}
