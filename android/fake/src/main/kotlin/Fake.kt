package app.steady.fake

import android.app.Activity
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.InsertRecordsResponse
import android.health.connect.datatypes.Metadata
import android.health.connect.datatypes.StepsRecord
import android.os.Bundle
import android.os.OutcomeReceiver
import android.util.Log
import java.time.LocalDate
import java.time.ZoneId

/** Writes steps as another app: --el steps 5000 --ei ago 0 --ei minute 5 */
class Seed : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val start = LocalDate.now().minusDays(intent.getIntExtra("ago", 0).toLong()).atStartOfDay(ZoneId.systemDefault()).plusSeconds(intent.getIntExtra("minute", 1) * 60L).toInstant()
        val steps = StepsRecord.Builder(Metadata.Builder().build(), start, start.plusSeconds(60), intent.getLongExtra("steps", 0)).build()
        getSystemService(HealthConnectManager::class.java).insertRecords(listOf(steps), mainExecutor, object : OutcomeReceiver<InsertRecordsResponse, HealthConnectException> {
            override fun onResult(r: InsertRecordsResponse) { Log.i("STEADYFAKE", "seeded"); finish() }
            override fun onError(e: HealthConnectException) { Log.i("STEADYFAKE", "seed failed $e"); finish() }
        })
    }
}

/** Stands where the installed Steady would be, and notes the link it was opened with. */
class Catch : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        Log.i("STEADYFAKE", "opened ${intent.dataString}")
        finish()
    }
}
