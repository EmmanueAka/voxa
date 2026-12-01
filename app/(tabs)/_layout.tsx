import { Ionicons } from "@expo/vector-icons";
import { Tabs, router } from "expo-router";
import { TouchableOpacity, View } from "react-native";

export default function TabLayout() {
	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				tabBarActiveTintColor: "#aa352a",
				tabBarInactiveTintColor: "#555f73",
				tabBarStyle: {
					backgroundColor: "#ffffff",
					borderTopColor: "#e5eeff",
					height: 66,
					paddingBottom: 8,
					paddingTop: 6,
				},
				tabBarLabelStyle: {
					fontSize: 11,
					fontWeight: "600",
				},
			}}
		>
			<Tabs.Screen
				name="home"
				options={{
					title: "Rooms",
					tabBarIcon: ({ color, focused }) => (
						<Ionicons
							name={focused ? "radio" : "radio-outline"}
							size={22}
							color={color}
						/>
					),
				}}
			/>
			<Tabs.Screen
				name="circles"
				options={{
					title: "Circles",
					tabBarIcon: ({ color, focused }) => (
						<Ionicons
							name={focused ? "people" : "people-outline"}
							size={22}
							color={color}
						/>
					),
				}}
			/>
			<Tabs.Screen
				name="create-trigger"
				options={{
					title: "Create",
					tabBarButton: () => (
						<TouchableOpacity
							onPress={() => router.push("/(tabs)/home?openCreate=1")}
							activeOpacity={0.85}
							className="items-center justify-center -mt-5 px-2"
						>
							<View className="w-13 h-13 rounded-full bg-[#f46b5b] items-center justify-center shadow-md border-4 border-[#f8f9ff]">
								<Ionicons name="add" size={28} color="#FFFFFF" />
							</View>
						</TouchableOpacity>
					),
				}}
			/>
			<Tabs.Screen
				name="schedule"
				options={{
					title: "Schedule",
					tabBarIcon: ({ color, focused }) => (
						<Ionicons
							name={focused ? "calendar" : "calendar-outline"}
							size={22}
							color={color}
						/>
					),
				}}
			/>
			<Tabs.Screen
				name="profile"
				options={{
					title: "Profile",
					tabBarIcon: ({ color, focused }) => (
						<Ionicons
							name={focused ? "person-circle" : "person-circle-outline"}
							size={23}
							color={color}
						/>
					),
				}}
			/>
		</Tabs>
	);
}
