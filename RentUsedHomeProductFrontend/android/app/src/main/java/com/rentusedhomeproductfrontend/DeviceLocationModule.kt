package com.rentusedhomeproductfrontend

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.atomic.AtomicBoolean

class DeviceLocationModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "DeviceLocation"

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun getCurrentPosition(timeoutMs: Double, promise: Promise) {
    val ctx = reactApplicationContext
    val hasFine =
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED
    val hasCoarse =
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED

    if (!hasFine && !hasCoarse) {
      promise.reject("PERMISSION_DENIED", "Location permission not granted")
      return
    }

    val lm = ctx.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    if (lm == null) {
      promise.reject("NO_SERVICE", "LocationManager unavailable")
      return
    }

    val isEnabled =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        lm.isLocationEnabled
      } else {
        lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
          lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
      }

    if (!isEnabled) {
      promise.reject("LOCATION_DISABLED", "Device Location (GPS) is turned off")
      return
    }

    // Fast path: return very fresh (< 2 min) accurate last-known location immediately
    val recentBest = getBestLastKnownLocation(lm, maxAgeMs = 120_000L, maxAccuracyMeters = 120f)
    if (recentBest != null) {
      promise.resolve(locationToMap(recentBest))
      return
    }

    val settled = AtomicBoolean(false)
    val handler = Handler(Looper.getMainLooper())
    val signals = mutableListOf<CancellationSignal>()
    val listeners = mutableListOf<LocationListener>()

    fun cleanup() {
      handler.removeCallbacksAndMessages(null)
      signals.forEach {
        try {
          it.cancel()
        } catch (_: Exception) {}
      }
      signals.clear()
      listeners.forEach {
        try {
          lm.removeUpdates(it)
        } catch (_: Exception) {}
      }
      listeners.clear()
    }

    fun resolveOnce(loc: Location) {
      if (settled.compareAndSet(false, true)) {
        cleanup()
        promise.resolve(locationToMap(loc))
      }
    }

    val providers = mutableListOf<String>()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && lm.allProviders.contains(LocationManager.FUSED_PROVIDER)) {
      providers.add(LocationManager.FUSED_PROVIDER)
    }
    if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
      providers.add(LocationManager.GPS_PROVIDER)
    }
    if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
      providers.add(LocationManager.NETWORK_PROVIDER)
    }

    if (providers.isEmpty()) {
      val fallback = getBestLastKnownLocation(lm, maxAgeMs = Long.MAX_VALUE, maxAccuracyMeters = Float.MAX_VALUE)
      if (fallback != null) {
        promise.resolve(locationToMap(fallback))
      } else {
        promise.reject("NO_PROVIDER", "No enabled location providers")
      }
      return
    }

    val effectiveTimeout = timeoutMs.toLong().coerceIn(2500L, 15000L)
    handler.postDelayed(
      {
        if (settled.compareAndSet(false, true)) {
          cleanup()
          val fallback = getBestLastKnownLocation(lm, maxAgeMs = Long.MAX_VALUE, maxAccuracyMeters = Float.MAX_VALUE)
          if (fallback != null) {
            promise.resolve(locationToMap(fallback))
          } else {
            promise.reject("TIMEOUT", "GPS fix timed out")
          }
        }
      },
      effectiveTimeout,
    )

    handler.post {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val executor = ContextCompat.getMainExecutor(ctx)
        for (provider in providers) {
          try {
            val sig = CancellationSignal()
            signals.add(sig)
            lm.getCurrentLocation(provider, sig, executor) { loc ->
              if (loc != null) {
                resolveOnce(loc)
              }
            }
          } catch (_: Exception) {}
        }
      } else {
        for (provider in providers) {
          try {
            val listener =
              object : LocationListener {
                override fun onLocationChanged(loc: Location) {
                  resolveOnce(loc)
                }

                @Deprecated("Deprecated in Java")
                override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
                override fun onProviderEnabled(provider: String) {}
                override fun onProviderDisabled(provider: String) {}
              }
            listeners.add(listener)
            @Suppress("DEPRECATION")
            lm.requestSingleUpdate(provider, listener, Looper.getMainLooper())
          } catch (_: Exception) {}
        }
      }
    }
  }

  @SuppressLint("MissingPermission")
  private fun getBestLastKnownLocation(
    lm: LocationManager,
    maxAgeMs: Long,
    maxAccuracyMeters: Float,
  ): Location? {
    val now = System.currentTimeMillis()
    val candidates = mutableListOf<Location>()
    val providerNames = mutableListOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      providerNames.add(0, LocationManager.FUSED_PROVIDER)
    }

    for (p in providerNames) {
      try {
        val loc = lm.getLastKnownLocation(p)
        if (loc != null) {
          val age = now - loc.time
          if (age <= maxAgeMs && (!loc.hasAccuracy() || loc.accuracy <= maxAccuracyMeters)) {
            candidates.add(loc)
          }
        }
      } catch (_: Exception) {}
    }

    return candidates.minWithOrNull(
      compareBy<Location> { if (it.hasAccuracy()) it.accuracy else 9999f }.thenByDescending { it.time }
    )
  }

  private fun locationToMap(loc: Location) =
    Arguments.createMap().apply {
      putDouble("latitude", loc.latitude)
      putDouble("longitude", loc.longitude)
      putDouble("accuracy", if (loc.hasAccuracy()) loc.accuracy.toDouble() else 0.0)
      putString("provider", loc.provider ?: "gps")
      putDouble("timestamp", loc.time.toDouble())
      putString("source", "gps")
    }
}
