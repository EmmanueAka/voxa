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