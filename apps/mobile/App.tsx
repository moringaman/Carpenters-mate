import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import HomeScreen from "./src/screens/HomeScreen";
import EditorScreen from "./src/screens/EditorScreen";
import ResultScreen from "./src/screens/ResultScreen";
import ModelScreen, { ModelParams } from "./src/screens/ModelScreen";
import { BaseTemplate, BuildResult } from "./src/types";
import { colors } from "./src/theme";

type RootStackParamList = {
  Home: undefined;
  Editor: { template: BaseTemplate };
  Result: BuildResult;
  Model: ModelParams | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerShown: true,
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "800", fontSize: 20, color: colors.text },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Editor"
          component={EditorScreen}
          options={{ title: "Configure", headerShown: false }}
        />
        <Stack.Screen
          name="Result"
          component={ResultScreen}
          options={{ title: "Build Plan", headerShown: false }}
        />
        <Stack.Screen
          name="Model"
          component={ModelScreen}
          options={{ title: "3D Build Plan", headerShown: false }}
        />
      </Stack.Navigator>
      <StatusBar style="dark" />
    </NavigationContainer>
  );
}
