package app.steady.steps

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.health.connect.AggregateRecordsGroupedByPeriodResponse
import android.health.connect.AggregateRecordsRequest
import android.health.connect.AggregateRecordsResponse
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.LocalTimeRangeFilter
import android.health.connect.datatypes.DataOrigin
import android.health.connect.datatypes.StepsRecord.STEPS_COUNT_TOTAL
import android.net.Uri
import android.os.OutcomeReceiver
import java.time.LocalDate
import java.time.Period

const val READ_STEPS = "android.permission.health.READ_STEPS"
private const val STEADY = "https://shauryasiddham.github.io/Workout-App/"
private const val DAYS = 7L

fun Context.allowed() = checkSelfPermission(READ_STEPS) == PackageManager.PERMISSION_GRANTED

class Reading(val days: Map<LocalDate, Long>) {
    val today get() = days[LocalDate.now()] ?: 0L
}

private fun lastWeek(): AggregateRecordsRequest.Builder<Long> {
    val first = LocalDate.now().minusDays(DAYS - 1)
    val span = LocalTimeRangeFilter.Builder().setStartTime(first.atStartOfDay()).setEndTime(first.plusDays(DAYS).atStartOfDay()).build()
    return AggregateRecordsRequest.Builder<Long>(span).addAggregationType(STEPS_COUNT_TOTAL)
}

/** Which apps shared steps in the last week. */
fun Context.stepApps(done: (Set<String>) -> Unit) {
    val health = getSystemService(HealthConnectManager::class.java) ?: return done(emptySet())
    try {
        health.aggregate(lastWeek().build(), mainExecutor, object : OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException> {
            override fun onResult(result: AggregateRecordsResponse<Long>) = done(result.getDataOrigins(STEPS_COUNT_TOTAL).mapNotNullTo(LinkedHashSet()) { it.packageName })
            override fun onError(error: HealthConnectException) = done(emptySet())
        })
    } catch (e: RuntimeException) {
        done(emptySet())
    }
}

/** Steps per day for the last week: from one app, or Android's own total, which never counts the same steps twice. */
fun Context.read(source: String?, done: (Reading?) -> Unit) {
    val health = getSystemService(HealthConnectManager::class.java) ?: return done(null)
    val ask = lastWeek()
    if (source != null) ask.addDataOriginsFilter(DataOrigin.Builder().setPackageName(source).build())
    try {
        health.aggregateGroupByPeriod(ask.build(), Period.ofDays(1), mainExecutor, object : OutcomeReceiver<List<AggregateRecordsGroupedByPeriodResponse<Long>>, HealthConnectException> {
            override fun onResult(result: List<AggregateRecordsGroupedByPeriodResponse<Long>>) {
                val days = HashMap<LocalDate, Long>()
                for (day in result) {
                    val n = day.get(STEPS_COUNT_TOTAL) ?: continue
                    if (n > 0) days[day.startTime.toLocalDate()] = n
                }
                done(Reading(days))
            }

            override fun onError(error: HealthConnectException) = done(null)
        })
    } catch (e: RuntimeException) {
        done(null) // permission taken away between checking and asking
    }
}

/** Which app you picked as the source; null is Android's combined total. */
var Context.source: String?
    get() = getSharedPreferences("steady", Context.MODE_PRIVATE).getString("source", null)
    set(v) = getSharedPreferences("steady", Context.MODE_PRIVATE).edit().putString("source", v).apply()

var Context.isSetUp: Boolean
    get() = getSharedPreferences("steady", Context.MODE_PRIVATE).getBoolean("ready", false)
    set(v) = getSharedPreferences("steady", Context.MODE_PRIVATE).edit().putBoolean("ready", v).apply()

/** Open the Steady you already have. Steps go after the #, a part of the link that is never sent to the website. */
fun Context.openSteady(r: Reading?) {
    val steps = r?.days?.entries?.sortedByDescending { it.key }?.joinToString(",") { "${it.key}:${it.value}" }
    val link = Uri.parse(if (steps.isNullOrEmpty()) STEADY else "$STEADY#steps=$steps&at=${System.currentTimeMillis()}")
    val view = Intent(Intent.ACTION_VIEW, link).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val installed = packageManager.queryIntentActivities(view, PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_ALL.toLong()))
        .map { it.activityInfo }
        .firstOrNull { it.packageName.startsWith("org.chromium.webapk.") }
    val tries = listOfNotNull(
        installed?.let { Intent(view).setClassName(it.packageName, it.name) },
        Intent(view).setPackage("com.android.chrome"),
        view,
    )
    for (t in tries) if (runCatching { startActivity(t) }.isSuccess) return
}

/** An app's name for people. Android's own counter has no app behind it. */
fun Context.nameOf(pkg: String): String =
    if (pkg == "android") "This phone"
    else runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString() }
        .getOrDefault(if (pkg.startsWith("android") || !pkg.contains('.')) "This phone" else pkg)
