export interface CustomButtonsProps{
	onPress: () => void;
	title?: string;
	style?: string;
	leftIcon?: React.ReactNode;
	textStyle?: string;
	isLoading?: boolean;
}

export interface CustomInputProps{
	placeholder: string;
	value: string;
	title?: string;
	otherStyles?: string;
	secureTextEntry?: boolean;
	handleChangeText: (text: string) => void;
	isPhone?: boolean;
	countryCode?: string;
	onCountryCodeChange?: (code: string) => void;
}

export interface AudioCodecProfile{
	mode: 'data-saver' | 'standard';
	codec: 'opus';
	maxBitrate: number;
	sampleRate: number;
	dtx: boolean;
	red: boolean;
	label: string;
	estimatedUsage: string;
}

export interface UpdateProfilePayload{
	phone_number: string;
	display_name: string;
	low_bandwidth: boolean;
	joined_circles: string[];
}

export interface CachedPrayerRoom {
	id: string;
	title: string;
	host: string;
	hostPhone?: string;
	topic: string;
	circle: string;
	status: 'live' | 'scheduled';
	listeners: number;
	scheduleLabel?: string;
	featured?: boolean;
}
