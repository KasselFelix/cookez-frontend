import LottieView from 'lottie-react-native';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import { useTheme } from '../contexts/ThemeProvider';
import addressIp from '../modules/addressIp';
import { enterApp } from '../modules/sessionNavigation';
import { addUserToStore } from '../reducers/user';
import buttonStyles from '../styles/Button';
import MyButton from './MyButton';
import InlineMessage from './feedback/InlineMessage';
import useT from '../i18n/useT';

// The API's minimum, in code points: `.length` counts UTF-16 units, where an
// emoji counts for two.
const MIN_PASSWORD_LENGTH = 8;

export default function SignUp({ navigation }) {
  const [email, setEmail] = useState('');
  const [firstname, setFirstname] = useState('');
  const [lastname, setLastname] = useState('');
  const [username, setUsername] = useState('');
  const [age, setAge] = useState(0);
  const [password, setPassword] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Error shown inside the modal: a toast would stay hidden under it.
  const [error, setError] = useState('');
  const t = useT();
  const css = useTheme();
  const inputStyle = [
    styles.input,
    {
      backgroundColor: css.input.bg,
      borderColor: css.input.borderColor,
      borderWidth: css.input.borderWidth,
      borderRadius: css.input.borderRadius,
      paddingVertical: css.input.paddingV,
      paddingHorizontal: css.input.paddingH,
      color: css.input.textColor,
      fontFamily: css.input.fontFamily,
      fontSize: css.input.fontSize,
    },
  ];
  // Typing again clears the last error.
  const edit = (setter) => (value) => {
    setter(value);
    setError('');
  };

  const dispatch = useDispatch();

  const signUpUser = () => {
    // Refused here, without a request. An empty password still goes to the
    // API, which answers that a field is missing.
    if (password && [...password].length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.passwordTooShort', { min: MIN_PASSWORD_LENGTH }));
      return;
    }
    // setLoading(true);
    setError('');

    fetch(`${addressIp}/users/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim(),
        firstname: firstname.trim(),
        lastname: lastname.trim(),
        username: username.trim(),
        age: age,
        password: password,
        image: 'default_M',
        settings: {
          allergy: [],
          gender: null,
          householdComposition: 0,
        },
      }),
    })
      // Too many accounts from this network: the API's 429 is JSON with an
      // English error, the firewall's is plain text. Both get one translated message.
      .then((res) =>
        res.status === 429 ? { result: false, error: t('auth.tooManySignUps') } : res.json(),
      )
      .then((data) => {
        // console.log(data);
        if (data.result) {
          setSubmitted(true);
          dispatch(addUserToStore(data.newUser));
        } else if (data.error === 'Password too short') {
          // The API's own check, should a password get past the one above.
          setError(t('auth.passwordTooShort', { min: MIN_PASSWORD_LENGTH }));
        } else {
          setError(data.error || t('common.error'));
        }
      })
      .catch(() => {
        setError(t('common.networkError'));
      });
    // .finally(() => setLoading(false))
  };

  const handleAnimationFinish = () => {
    setSubmitted(false);
    setModalVisible(false);
    enterApp(navigation);
  };

  // Closed during the request, the window has no animation left to end: the
  // user would stay on this screen, signed in.
  useEffect(() => {
    if (submitted && !modalVisible) enterApp(navigation);
  }, [submitted, modalVisible, navigation]);

  // Android back button. The end of the success animation enters the app: the
  // window stays open until then.
  const handleBack = () => {
    if (!submitted) setModalVisible(false);
  };

  return (
    <SafeAreaView style={styles.buttonWrapper}>
      <MyButton
        dataFlow={() => {
          setError('');
          setModalVisible(true);
        }}
        testID="signup-open"
        text={t('auth.signUp.open')}
        buttonType={buttonStyles.buttonOne}
      />
      <Modal
        visible={modalVisible}
        animationType="none"
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={handleBack}
      >
        <View style={[styles.modal, { backgroundColor: css.palette.overlayDark }]}>
          {submitted ? (
            <LottieView
              testID="signup-success"
              source={require('../assets/animation/Animation - 1723553895120.json')}
              autoPlay
              loop={false}
              onAnimationFinish={handleAnimationFinish}
              style={styles.lottieAnim}
            />
          ) : (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: css.palette.surfaceCard,
                  borderRadius: css.radius.lg,
                  padding: css.spacing.md,
                  ...css.shadow.lg,
                },
              ]}
            >
              {/* On a small screen the buttons fall below the card: the bar shows it scrolls. */}
              <ScrollView automaticallyAdjustKeyboardInsets={true} persistentScrollbar={true}>
                <Text
                  style={{
                    color: css.palette.neutral900,
                    fontFamily: css.typography.fontHeading,
                    fontSize: css.typography.h3Size,
                    marginBottom: css.spacing.sm,
                  }}
                >
                  {t('auth.signUp.title')}
                </Text>

                <TextInput
                  placeholder={t('auth.signUp.firstname')}
                  accessibilityLabel={t('auth.signUp.firstname')}
                  placeholderTextColor={css.input.placeholderColor}
                  style={inputStyle}
                  value={firstname}
                  onChangeText={edit(setFirstname)}
                />
                <TextInput
                  placeholder={t('auth.signUp.lastname')}
                  accessibilityLabel={t('auth.signUp.lastname')}
                  placeholderTextColor={css.input.placeholderColor}
                  style={inputStyle}
                  value={lastname}
                  onChangeText={edit(setLastname)}
                />
                <TextInput
                  placeholder={t('auth.signUp.username')}
                  accessibilityLabel={t('auth.signUp.username')}
                  placeholderTextColor={css.input.placeholderColor}
                  autoCapitalize="none"
                  style={inputStyle}
                  value={username}
                  onChangeText={edit(setUsername)}
                />
                <TextInput
                  placeholder={t('auth.signUp.age')}
                  accessibilityLabel={t('auth.signUp.age')}
                  placeholderTextColor={css.input.placeholderColor}
                  keyboardType="number-pad"
                  style={inputStyle}
                  value={age}
                  onChangeText={edit(setAge)}
                />
                <TextInput
                  placeholder={t('auth.signUp.email')}
                  accessibilityLabel={t('auth.signUp.email')}
                  placeholderTextColor={css.input.placeholderColor}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  autoCapitalize="none"
                  style={inputStyle}
                  value={email}
                  onChangeText={edit(setEmail)}
                />
                <TextInput
                  testID="signup-password"
                  placeholder={t('auth.signUp.password')}
                  accessibilityLabel={t('auth.signUp.password')}
                  placeholderTextColor={css.input.placeholderColor}
                  textContentType="password"
                  autoComplete="new-password"
                  autoCapitalize="none"
                  secureTextEntry={true}
                  style={inputStyle}
                  value={password}
                  onChangeText={edit(setPassword)}
                />

                <InlineMessage testID="signup-error" message={error} style={styles.error} />
                <View style={{ gap: css.spacing.sm, marginTop: css.spacing.sm }}>
                  <MyButton
                    testID="signup-submit"
                    dataFlow={signUpUser}
                    text={t('auth.signUp.submit')}
                    buttonType={buttonStyles.buttonThree}
                  />
                  <MyButton
                    dataFlow={() => setModalVisible(false)}
                    text={t('common.close')}
                    buttonType={buttonStyles.buttonThree}
                  />
                </View>
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  buttonWrapper: {
    width: '100%',
    marginBottom: 5,
  },
  modal: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '85%',
    maxHeight: '90%',
  },
  input: {
    width: '100%',
    marginVertical: 4,
  },
  error: {
    marginTop: 8,
  },
  lottieAnim: {
    width: '100%',
    height: '100%',
  },
});
