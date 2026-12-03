import { Ionicons } from "@expo/vector-icons";
import { Tabs, router } from "expo-router";
import { TouchableOpacity, View } from "react-native";

const tabIconColor = (color: string | number | object | null | undefined) =>
	typeof color === "string" ? color : "#555f73";

export default function TabLayout() {
	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				tabBarActiveTintColor: "#f46b5b",
				tabBarInactiveTintColor: "#555f73",
				tabBarStyle: {
					position: "absolute",
					bottom: 25,
					left: 20,
					right: 20,
					elevation: 3,
					backgroundColor: "#1A2436",
					borderTopColor: "#e5eeff",
					borderRadius: 50,
					height: 70,
					shadowColor: "#000",
					shadowRadius: 6,
					paddingHorizontal: 10,
					marginHorizontal: 10,
					borderStyle: "solid",
					borderColor: "#545454",
					paddingBottom: 8,
					paddingTop: 8,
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
							color={tabIconColor(color)}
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
							color={tabIconColor(color)}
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
							color={tabIconColor(color)}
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
							color={tabIconColor(color)}
						/>
					),
				}}
			/>
		</Tabs>
	);
}
