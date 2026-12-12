package expo.modules.sosyosparkbilling

import android.os.Handler
import android.os.Looper
import com.android.billingclient.api.*
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Only Google's payment UI runs here. Entitlement verification and consumption run on the server. */
class SosyoSparkBillingModule : Module(), PurchasesUpdatedListener {
  private val main = Handler(Looper.getMainLooper())
  private var client: BillingClient? = null
  private var connecting = false
  private val waiting = mutableListOf<Pair<Promise, (BillingClient) -> Unit>>()
  private val details = mutableMapOf<String, ProductDetails>()
  private var pending: Promise? = null
  private var pendingProduct: String? = null
  private var pendingTimeout: Runnable? = null

  override fun definition() = ModuleDefinition {
    Name("SosyoSparkBilling")
    Events("purchasesUpdated")

    AsyncFunction("products") { ids: List<String>, promise: Promise ->
      main.post {
        if (ids.isEmpty() || ids.size > 10 || ids.any { !it.matches(Regex("sosyospark_(premium_(monthly|yearly)|participation_(1|3|5|10))")) }) {
          promise.reject("STORE_PRODUCT_INVALID", "Invalid store product", null)
        } else ready(promise) { billing ->
          val products = ids.distinct().map { QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.INAPP).build() }
          billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(products).build()) { result, response ->
            main.post {
              if (result.responseCode != BillingClient.BillingResponseCode.OK) fail(promise, result.responseCode)
              else {
                val available = response.productDetailsList.mapNotNull { product ->
                  val offer = offer(product) ?: return@mapNotNull null
                  details[product.productId] = product
                  mapOf("productId" to product.productId, "price" to offer.formattedPrice, "currency" to offer.priceCurrencyCode)
                }
                promise.resolve(available)
              }
            }
          }
        }
      }
    }
    AsyncFunction("purchase") { id: String, accountId: String, checkoutId: String, promise: Promise ->
      main.post {
        val product = details[id]
        val selectedOffer = product?.let { offer(it) }
        val offerToken = selectedOffer?.offerToken
        val activity = appContext.currentActivity
        when {
          pending != null -> promise.reject("STORE_BUSY", "Another purchase is in progress", null)
          product == null || selectedOffer == null || offerToken.isNullOrEmpty() || selectedOffer.priceCurrencyCode != "TRY" -> promise.reject("STORE_PRODUCT_UNAVAILABLE", "Refresh the store product", null)
          activity == null -> promise.reject("STORE_ACTIVITY_UNAVAILABLE", "Activity is unavailable", null)
          !accountId.matches(Regex("[a-f0-9]{64}")) || !checkoutId.matches(Regex("[a-f0-9-]{36}")) -> promise.reject("STORE_ACCOUNT_INVALID", "Invalid account binding", null)
          else -> ready(promise) { billing ->
            if (pending != null) {
              promise.reject("STORE_BUSY", "Finish the current purchase first", null)
              return@ready
            }
            pending = promise; pendingProduct = id
            val params = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).setOfferToken(offerToken).build()
            val result = billing.launchBillingFlow(activity, BillingFlowParams.newBuilder()
              .setProductDetailsParamsList(listOf(params)).setObfuscatedAccountId(accountId).setObfuscatedProfileId(checkoutId).build())
            if (result.responseCode != BillingClient.BillingResponseCode.OK) finishFailure(result.responseCode)
            else {
              val timeout = Runnable { finishFailure(BillingClient.BillingResponseCode.SERVICE_TIMEOUT) }
              pendingTimeout = timeout; main.postDelayed(timeout, 180_000)
            }
          }
        }
      }
    }
    AsyncFunction("purchases") { promise: Promise ->
      main.post { ready(promise) { billing ->
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { result, purchases ->
          main.post { if (result.responseCode != BillingClient.BillingResponseCode.OK) fail(promise, result.responseCode)
            else promise.resolve(purchases.filter { it.products.size == 1 }.map { purchase(it) }) }
        }
      } }
    }
    OnDestroy {
      main.post {
        finishFailure(BillingClient.BillingResponseCode.SERVICE_DISCONNECTED)
        waiting.toList().forEach { fail(it.first, BillingClient.BillingResponseCode.SERVICE_DISCONNECTED) }; waiting.clear()
        client?.endConnection(); client = null; connecting = false; details.clear()
      }
    }
  }

  private fun offer(product: ProductDetails): ProductDetails.OneTimePurchaseOfferDetails? =
    product.oneTimePurchaseOfferDetailsList?.firstOrNull {
      it.purchaseOptionId == "buy" && !it.offerToken.isNullOrEmpty() && it.offerId.isNullOrEmpty() && it.rentalDetails == null && it.preorderDetails == null
    }

  private fun ready(promise: Promise, action: (BillingClient) -> Unit) {
    val context = appContext.reactContext
    if (context == null) { promise.reject("STORE_UNAVAILABLE", "Store is unavailable", null); return }
    val billing = client ?: BillingClient.newBuilder(context.applicationContext).setListener(this)
      .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
      .enableAutoServiceReconnection().build().also { client = it }
    if (billing.isReady) { action(billing); return }
    waiting.add(promise to action)
    if (connecting) return
    connecting = true
    billing.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(result: BillingResult) { main.post {
        connecting = false
        val tasks = waiting.toList(); waiting.clear()
        tasks.forEach { if (result.responseCode == BillingClient.BillingResponseCode.OK) it.second(billing) else fail(it.first, result.responseCode) }
      } }
      override fun onBillingServiceDisconnected() { main.post { connecting = false } }
    })
    main.postDelayed({ if (waiting.isNotEmpty() && !billing.isReady) {
      connecting = false; val tasks = waiting.toList(); waiting.clear()
      tasks.forEach { fail(it.first, BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE) }
    } }, 15_000)
  }

  override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) { main.post {
    if (result.responseCode == BillingClient.BillingResponseCode.OK) sendEvent("purchasesUpdated", emptyMap<String, Any>())
    val promise = pending ?: return@post
    if (result.responseCode != BillingClient.BillingResponseCode.OK) { finishFailure(result.responseCode); return@post }
    val value = purchases?.firstOrNull { it.products.size == 1 && it.products.first() == pendingProduct } ?: return@post
    pendingTimeout?.let { main.removeCallbacks(it) }; pendingTimeout = null; pending = null; pendingProduct = null
    promise.resolve(purchase(value))
  } }
  private fun purchase(value: Purchase) = mapOf("productId" to value.products.first(), "purchaseToken" to value.purchaseToken,
    "state" to if (value.purchaseState == Purchase.PurchaseState.PURCHASED) "purchased" else "pending")
  private fun finishFailure(code: Int) {
    pendingTimeout?.let { main.removeCallbacks(it) }; pendingTimeout = null
    val promise = pending; pending = null; pendingProduct = null
    if (promise != null) fail(promise, code)
  }
  private fun fail(promise: Promise, code: Int) = promise.reject(
    if (code == BillingClient.BillingResponseCode.USER_CANCELED) "STORE_CANCELLED" else "STORE_UNAVAILABLE",
    "Google Play purchase could not be completed", null)
}
