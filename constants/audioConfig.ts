import {AudioCodecProfile} from "../types";

export const getAudioCodecConfig = (lowBandwidth: boolean): AudioCodecProfile => {
	if(lowBandwidth) {
		return {
			mode: 'data-saver',
			codec: 'opus',
			maxBitrate: 16_000,
			sampleRate: 16_000,
			dtx: true,
			red: false,
			label: 'Opus 16 kbs * Data-Saver',
			estimatedUsage: '~7 MB / hr'
		};
	}
	return {
		mode: 'standard',
		codec: 'opus',
		maxBitrate: 32_000,
		sampleRate: 24_000,
		dtx: true,
		red: true,
		label: 'Opus 32 kbps * High Clarity',
		estimatedUsage: '~14 MB / hr'
	}
}