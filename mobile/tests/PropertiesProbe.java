import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

class PropertiesProbe {
    public static void main(String[] args) throws Exception {
        var properties = new Properties();
        try (var reader = Files.newBufferedReader(Path.of(args[0]), StandardCharsets.UTF_8)) {
            properties.load(reader);
        }
        if (!args[1].equals(properties.getProperty("sdk.dir"))) {
            throw new AssertionError("SDK path did not survive Java Properties parsing");
        }
        if (!"keep this".equals(properties.getProperty("custom.value"))) {
            throw new AssertionError("Unrelated local property changed");
        }
        System.out.println("JAVA_SDK_PROPERTIES_ROUNDTRIP_PASSED");
    }
}
