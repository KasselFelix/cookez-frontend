import { StyleSheet, View, Text } from 'react-native';
import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import css from '../styles/Global';
import StaticScreenStatusBar from '../components/StaticScreenStatusBar';
import buttonStyles from '../styles/Button';
import MyButton from '../components/MyButton';
import MySmallButton from '../components/MySmallButton';
import LottieView from 'lottie-react-native';
import useT from '../i18n/useT';

import { FontAwesome } from '@expo/vector-icons';

export default function MoreFeaturesScreen({ navigation }) {
  const t = useT();
  return (
    <SafeAreaView style={styles.container}>
      <StaticScreenStatusBar />
      <View style={styles.header}>
        <MySmallButton
          dataFlow={() => navigation.goBack()}
          text={<FontAwesome name="angle-double-left" size={30} color={'white'} />}
          buttonType={buttonStyles.buttonSmall}
        />
        <View style={styles.btnEmpty}></View>
      </View>
      <LottieView
        style={styles.lottieAnim}
        source={require('../assets/animation/Animation - 1723426951688.json')}
        autoPlay
        loop
      />
      <View style={styles.featuresContainer}>
        <Text style={styles.title}>{t('auth.moreFeatures.title')}</Text>
        <Text style={styles.feature}>{t('auth.moreFeatures.features.like')}</Text>
        <Text style={styles.feature}>{t('auth.moreFeatures.features.comment')}</Text>
        <Text style={styles.feature}>{t('auth.moreFeatures.features.vote')}</Text>
        <Text style={styles.feature}>{t('auth.moreFeatures.features.createRecipes')}</Text>
        <Text style={styles.feature}>{t('auth.moreFeatures.features.savePreferences')}</Text>
      </View>
      <View style={styles.buttonsContainer}>
        <View style={styles.buttons}>
          <MyButton
            dataFlow={() => navigation.navigate('Login')}
            text={t('auth.moreFeatures.signUp')}
            buttonType={buttonStyles.buttonTwo}
          />
        </View>
        <View style={styles.buttons}>
          <MyButton
            dataFlow={() => navigation.navigate('Home')}
            text={t('auth.moreFeatures.skip')}
            buttonType={buttonStyles.buttonTwo}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // justifyContent:'center',
    // alignItems: 'center',
    marginTop: 20,
    backgroundColor: css.palette.neutral100,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: css.palette.black,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
    transform: [{ perspective: 1000 }, { rotateX: '10deg' }, { rotateY: '10deg' }],
  },

  header: {
    flex: 0,
    width: '90%',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  lottieAnim: {
    flex: 0,
    justifyContent: 'center',
    alignItems: 'center',
    width: '75%',
    height: '40%',
  },

  featuresContainer: {
    justifyContent: 'center',
    padding: 20,
    backgroundColor: css.palette.neutral100,
    borderRadius: 10,
    alignItems: 'center',
  },

  feature: {
    fontSize: css.typography.h4Size,
    color: css.palette.neutral700,
    marginVertical: 5,
  },

  buttonsContainer: {
    height: 200,
    marginBottom: 15,
  },

  buttons: {
    margin: 6,
  },

  animationContainer: {
    height: '70%',
    width: '90%',
    marginBottom: 10,
    borderRadius: 40,
    overflow: 'hidden',
  },
});
