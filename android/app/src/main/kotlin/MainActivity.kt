package app.steady.steps

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper

/** Reads your steps, hands them to Steady and gets out of the way. */
class MainActivity : Activity() {
    private val main = Handler(Looper.getMainLooper())
    private var gone = false

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        begin()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (!gone) begin()
    }

    private fun begin() {
        if (!allowed() || !isSetUp) {
            startActivity(Intent(this, SetupActivity::class.java))
            finish()
            return
        }
        // never keep you waiting for a number
        main.postDelayed({ leave(null) }, 2500)
        read(source) { leave(it) }
    }

    private fun leave(r: Reading?) {
        if (gone || isDestroyed) return
        gone = true
        main.removeCallbacksAndMessages(null)
        openSteady(r)
        finish()
    }
}
