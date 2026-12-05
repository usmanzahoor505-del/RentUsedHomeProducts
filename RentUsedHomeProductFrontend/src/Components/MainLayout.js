import React from "react";
import { View, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Outlet, useLocation } from "react-router";
import BottomTabBar from "./BottomTabBar";

export default function MainLayout() {
  const location = useLocation();

  // List of screens where bottom tab should be visible
  const showTabScreens = ["/home", "/add-product", "/my-adds", "/profile"];
  const shouldShowTab = showTabScreens.includes(location.pathname);

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Outlet />
      </View>
      {shouldShowTab && (
        <SafeAreaView edges={["bottom"]} style={styles.tabSafeArea}>
          <BottomTabBar />
        </SafeAreaView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  content: {
    flex: 1,
  },
  tabSafeArea: {
    backgroundColor: "#FFFFFF",
  },
});
