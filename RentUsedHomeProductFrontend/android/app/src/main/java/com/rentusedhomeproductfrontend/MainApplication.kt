package com.rentusedhomeproductfrontend

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.OkHttpClientProvider
import okhttp3.Credentials

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Ensure both NetworkingModule (axios/fetch) and Fresco (<Image>) pass SmarterASP trial preview auth cleanly
    val smarterAspCreds = Credentials.basic("11345603", "60-dayfreetrial")
    OkHttpClientProvider.setOkHttpClientFactory(
      OkHttpClientFactory {
        OkHttpClientProvider.createClientBuilder(applicationContext)
          .addInterceptor { chain ->
            val req = chain.request()
            if (req.url.host.equals("usmanzahoor505-001-site1.ftempurl.com", ignoreCase = true)) {
              chain.proceed(req.newBuilder().header("Authorization", smarterAspCreds).build())
            } else {
              chain.proceed(req)
            }
          }
          .build()
      }
    )
    loadReactNative(this)
  }
}
