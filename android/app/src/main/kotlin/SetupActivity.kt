package app.steady.steps

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.health.connect.HealthConnectManager
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.TextView
import java.text.NumberFormat

/** Allow steps, and choose which app's count to use. */
class SetupActivity : Activity() {
    private lateinit var page: LinearLayout
    private var refused = false
    private var round = 0

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        page = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        page.setPadding(dp(20), dp(28), dp(20), dp(20))
        // same behaviour on every version: draw edge to edge and keep clear of the bars ourselves
        window.setDecorFitsSystemWindows(false)
        val scroll = ScrollView(this).apply { addView(page); isFillViewport = true }
        scroll.setOnApplyWindowInsetsListener { _, i ->
            val b = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            page.setPadding(dp(20) + b.left, dp(28) + b.top, dp(20) + b.right, dp(20) + b.bottom)
            i
        }
        setContentView(scroll)
    }

    // also after coming back from the health app or Android's settings
    override fun onResume() {
        super.onResume()
        if (allowed()) sources() else ask()
    }

    override fun onRequestPermissionsResult(code: Int, names: Array<out String>, results: IntArray) {
        refused = results.firstOrNull() != PackageManager.PERMISSION_GRANTED
        if (allowed()) sources() else ask()
    }

    private fun ask() {
        round++
        page.removeAllViews()
        title("Your steps, in Steady")
        text("Steady Steps reads your step count and hands it to Steady. That’s all it does: it can’t see anything else and has no internet access.")
        if (refused) {
            text("Android didn’t allow it. If you changed your mind and nothing pops up, turn steps on in Android’s settings.")
            button("Open Android’s settings", true) {
                val to = Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS).putExtra(Intent.EXTRA_PACKAGE_NAME, packageName)
                if (runCatching { startActivity(to) }.isFailure) requestPermissions(arrayOf(READ_STEPS), 1)
            }
            button("Ask again", false) { requestPermissions(arrayOf(READ_STEPS), 1) }
        } else button("Allow steps", true) { requestPermissions(arrayOf(READ_STEPS), 1) }
        button("Open Steady without steps", false) { openSteady(null); finish() }
    }

    private fun sources() {
        val mine = ++round
        stepApps { apps ->
            if (mine != round || isDestroyed) return@stepApps
            val counts = HashMap<String, Long>()
            if (apps.isEmpty()) show(null, counts)
            else read(null) { all ->
                var left = apps.size
                for (app in apps) read(app) { r ->
                    counts[app] = r?.today ?: 0
                    if (--left == 0 && mine == round && !isDestroyed) show(all, counts)
                }
            }
        }
    }

    private fun show(all: Reading?, counts: Map<String, Long>) {
        page.removeAllViews()
        if (counts.isEmpty()) {
            title("No steps yet")
            text("No app has shared steps on this phone yet. In your health app (such as OHealth or Google Fit), look for data sharing or connected apps, and turn on Health Connect for steps. Then come back here.")
            text("Newer phones can also count steps by themselves. That starts now, so look again after a short walk.")
            button("Look again", true) { sources() }
            button("Open Health Connect", false) {
                runCatching { startActivity(Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")) }
            }
            button("Open Steady", false) { isSetUp = true; openSteady(null); finish() }
            return
        }
        // the chosen app may have stopped sharing: go back to the total
        if (source != null && source !in counts) source = null
        title("Which count is yours?")
        text("Pick the one closest to your step widget. You can change it later: hold the Steady Steps icon and tap Settings.")
        val group = RadioGroup(this)
        fun option(id: String?, name: String, n: Long, hint: String) {
            val b = RadioButton(this)
            b.id = View.generateViewId()
            b.text = "$name\n${NumberFormat.getIntegerInstance().format(n)} steps today$hint"
            b.textSize = 17f
            b.setTextColor(Color.WHITE)
            b.setPadding(dp(12), dp(14), dp(12), dp(14))
            group.addView(b, LinearLayout.LayoutParams(-1, -2))
            if (source == id) group.check(b.id)
            b.setOnClickListener { source = id }
        }
        option(null, "Phone total", all?.today ?: 0, " · overlaps counted once")
        for ((id, n) in counts.entries.sortedByDescending { it.value }) option(id, nameOf(id), n, "")
        page.addView(group, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(20) })
        button("Open Steady", true) {
            isSetUp = true
            startActivity(Intent(this, MainActivity::class.java))
            finish()
        }
        button("Look again", false) { sources() }
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()

    private fun title(s: String) = page.addView(TextView(this).apply {
        text = s
        textSize = 28f
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(Color.WHITE)
        isAccessibilityHeading = true
    }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(12) })

    private fun text(s: String) = page.addView(TextView(this).apply {
        text = s
        textSize = 16f
        setLineSpacing(0f, 1.2f)
        setTextColor(Color.rgb(176, 182, 194))
    }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(20) })

    private fun button(s: String, main: Boolean, tap: () -> Unit) = page.addView(Button(this).apply {
        text = s
        isAllCaps = false
        textSize = 17f
        typeface = Typeface.DEFAULT_BOLD
        stateListAnimator = null
        setTextColor(if (main) Color.rgb(15, 17, 21) else Color.WHITE)
        background = GradientDrawable().apply {
            cornerRadius = dp(16).toFloat()
            setColor(if (main) Color.rgb(198, 244, 50) else Color.rgb(28, 32, 40))
        }
        setOnClickListener { tap() }
    }, LinearLayout.LayoutParams(-1, dp(56)).apply { bottomMargin = dp(12) })
}
