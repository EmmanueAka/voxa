import { View, ActivityIndicator } from "react-native";

export default function Index() {
	return (
		<View className="flex-1 bg-[#effcf9] items-center justify-center">
			<ActivityIndicator size="large" color="#f46b5b" />
		</View>
	);
}
