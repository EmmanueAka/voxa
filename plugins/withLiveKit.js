const { withMainApplication } = require('@expo/config-plugins');

module.exports = function withLiveKit(config) {
    return withMainApplication(config, (config) => {
        let contents = config.modResults.contents;

        if (!contents.includes('com.livekit.reactnative.LiveKitReactNative')) {
            contents = contents.replace(
                'import android.app.Application',
                'import android.app.Application\nimport com.livekit.reactnative.LiveKitReactNative\nimport com.livekit.reactnative.audio.AudioType'
            );
        }

        if (!contents.includes('LiveKitReactNative.setup')) {
            contents = contents.replace(
                'super.onCreate()',
                'LiveKitReactNative.setup(this, AudioType.CommunicationAudioType())\n    super.onCreate()'
            );
        }

        config.modResults.contents = contents;
        return config;
    });
};
