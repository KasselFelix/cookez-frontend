import { StyleSheet, Text, View, Image } from 'react-native';
import React from 'react';
import css from '../styles/Global';
import LightScreenStatusBar from '../components/LightScreenStatusBar';

export default function MessageScreen() {
  return (
    <View style={styles.container}>
      <LightScreenStatusBar />
      <Text style={styles.text}>Search Recipe Screen</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    display: 'flex',
    backgroundColor: css.palette.secondary500,
    flex: 1,
  },
  text: {
    fontSize: 35,
    color: '#004643',
  },
});
