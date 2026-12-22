import { FontAwesome } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import InlineMessage from '../components/feedback/InlineMessage';
import MySmallButton from '../components/MySmallButton';
import SignIn from '../components/SignIn';
import SignUp from '../components/SignUp';
import useT from '../i18n/useT';
import buttonStyles from '../styles/Button';
import css from '../styles/Global';
import StaticScreenStatusBar from '../components/StaticScreenStatusBar';

export default function LoginScreen({ navigation, route }) {
  const t = useT();
  const sessionExpired = route?.params?.sessionExpired === true;
  // Set after the mount: TalkBack announces a change inside the live region,
  // not always a region that appears with its text already in it.
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    // The change after the mount is the point: rendering the text right away
    // would leave TalkBack silent.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotice(sessionExpired ? t('auth.sessionExpired') : null);
  }, [sessionExpired, t]);

  return (
    <View testID="login-screen" style={styles.container}>
      <StaticScreenStatusBar />
      <View style={styles.header}>
        <MySmallButton
          dataFlow={() => navigation.goBack()}
          text={<FontAwesome name="angle-double-left" size={30} color={'white'} />}
          buttonType={[buttonStyles.buttonSmall, styles.backButton]}
          accessibilityLabel={t('common.back')}
        />
        <View style={styles.btnEmpty}></View>
      </View>
      <InlineMessage
        type="warning"
        message={notice}
        testID="login-session-expired"
        style={styles.notice}
      />
      <View style={styles.buttonContainer}>
        <SignIn navigation={navigation} style={styles.signin} />
        <SignUp navigation={navigation} style={styles.signup} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingTop: '15%',
    backgroundColor: css.palette.accent500,
  },

  header: {
    flex: 0,
    width: '90%',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  backButton: {
    width: 48,
    height: 48,
  },

  notice: {
    width: '90%',
    alignSelf: 'center',
  },

  titlePage: {
    fontSize: css.typography.h5Size,
  },

  buttonContainer: {
    flex: 1,
    width: '90%',
    justifyContent: 'center',
    alignItems: 'center',
  },

  btn: {
    width: '100%',
    flexDirection: 'row',
  },
});
