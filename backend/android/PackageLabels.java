import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Looper;
import org.json.JSONObject;

// Entry point for app_process. No APK installation or persistent service.
public final class PackageLabels {
    public static void main(String[] args) throws Exception {
        Looper.prepareMainLooper();
        Class<?> activityThread = Class.forName("android.app.ActivityThread");
        Object thread = activityThread.getMethod("systemMain").invoke(null);
        Context context = (Context) activityThread.getMethod("getSystemContext").invoke(thread);
        PackageManager pm = context.getPackageManager();
        JSONObject labels = new JSONObject();
        int flags = PackageManager.MATCH_DISABLED_COMPONENTS | PackageManager.MATCH_UNINSTALLED_PACKAGES;
        for (ApplicationInfo app : pm.getInstalledApplications(flags)) {
            try {
                String label = pm.getApplicationLabel(app).toString().trim();
                if (!label.isEmpty() && !label.equals(app.packageName)) {
                    labels.put(app.packageName, label);
                }
            } catch (RuntimeException ignored) {
                // Resources can disappear during an update.
            }
        }
        System.out.println(labels);
    }
}
