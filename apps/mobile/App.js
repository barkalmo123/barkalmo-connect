import React from "react";
import { SafeAreaView, ScrollView, View, Text, Pressable, StyleSheet, Linking } from "react-native";

const WEB_URL = "https://barkalmo-connect.onrender.com";

export default function App() {
  const openWeb = () => Linking.openURL(WEB_URL);
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.brandRow}>
          <View style={styles.mark}><Text style={styles.markText}>B</Text></View>
          <View><Text style={styles.brand}>BARKALMO</Text><Text style={styles.subBrand}>CONNECT</Text></View>
        </View>
        <Text style={styles.eyebrow}>ONE ACCOUNT. ONE WORLD. CONNECTED.</Text>
        <Text style={styles.title}>Your world,{"\n"}in one place.</Text>
        <Text style={styles.copy}>A native social network and a unified workspace for the social platforms you choose to connect.</Text>
        <Pressable accessibilityRole="button" onPress={openWeb} style={styles.button}>
          <Text style={styles.buttonText}>Open Barkalmo Connect</Text>
        </Pressable>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Native app foundation</Text>
          <Text style={styles.cardCopy}>Android and iOS app identifiers, deep-link scheme and shared Connect API origin are configured.</Text>
          <Text style={styles.status}>AUTHENTICATION · WAITING FOR CENTRAL SSO BROKER DEPLOYMENT</Text>
          <Text style={styles.status}>LIVE SOCIAL DATA · WAITING FOR SERVER DATABASE ADAPTERS</Text>
        </View>
        <Text style={styles.footer}>Barkalmo Connect · Built for the Barkalmo ecosystem</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0b1429" },
  page: { flexGrow: 1, padding: 26, paddingTop: 34 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 54 },
  mark: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#4269ff", alignItems: "center", justifyContent: "center" },
  markText: { color: "#fff", fontSize: 24, fontWeight: "900" },
  brand: { color: "#fff", fontWeight: "900", letterSpacing: 2, fontSize: 12 },
  subBrand: { color: "#91a9e8", letterSpacing: 3, fontSize: 10, marginTop: 4 },
  eyebrow: { color: "#7f9cff", fontSize: 9, fontWeight: "800", letterSpacing: 1.4, marginBottom: 15 },
  title: { color: "#f2f6ff", fontSize: 43, fontWeight: "900", letterSpacing: -1.8, lineHeight: 48 },
  copy: { color: "#a5b5d3", fontSize: 14, lineHeight: 23, marginTop: 18, maxWidth: 330 },
  button: { backgroundColor: "#4269ff", borderRadius: 12, padding: 16, alignItems: "center", marginTop: 28 },
  buttonText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  card: { borderWidth: 1, borderColor: "#263b62", backgroundColor: "#111e39", borderRadius: 15, padding: 18, marginTop: 28 },
  cardTitle: { color: "#eaf1ff", fontSize: 15, fontWeight: "800" },
  cardCopy: { color: "#a2b3d2", fontSize: 12, lineHeight: 19, marginTop: 8 },
  status: { color: "#e9c47c", fontSize: 8, fontWeight: "800", letterSpacing: 0.4, marginTop: 13 },
  footer: { color: "#657a9f", fontSize: 10, marginTop: 40, textAlign: "center" }
});
