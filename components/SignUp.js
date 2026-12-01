import LottieView from 'lottie-react-native';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import addressIp from '../modules/addressIp';
import { enterApp } from '../modules/sessionNavigation';
import { addUserToStore } from '../reducers/user';
import buttonStyles from '../styles/Button';
import css from '../styles/Global';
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
      setError(t('auth.passwordTooShort'));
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
          setError(t('auth.passwordTooShort'));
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

  return (
    <SafeAreaView style={styles.buttonWrapper}>
      <MyButton
        dataFlow={() => {
          setError('');
          setModalVisible(true);
        }}
        text={'SIGN UP'}
        buttonType={buttonStyles.buttonOne}
      />
      <Modal visible={modalVisible} animationtType="fade" transparent>
        <View style={styles.modal}>
          {/* <View  style={styles.modalContainer}> */}
          {submitted ? (
            <LottieView
              source={require('../assets/animation/Animation - 1723553895120.json')}
              autoPlay
              loop={false}
              onAnimationFinish={handleAnimationFinish}
              style={styles.lottieAnim}
            />
          ) : (
            <View style={styles.shadowView}>
              <ScrollView style={styles.scroll} automaticallyAdjustKeyboardInsets={true}>
                <Text style={styles.modalTitle}>Register</Text>

                {/*lire la doc pour specifier les options manquante */}
                <TextInput
                  placeholder="firstname"
                  placeholderTextColor={'grey'}
                  style={styles.formStyle}
                  value={firstname}
                  onChangeText={edit(setFirstname)}
                />
                <TextInput
                  placeholder="lastname"
                  placeholderTextColor={'grey'}
                  style={styles.formStyle}
                  value={lastname}
                  onChangeText={edit(setLastname)}
                />
                <TextInput
                  placeholder="username"
                  placeholderTextColor={'grey'}
                  style={styles.formStyle}
                  value={username}
                  onChangeText={edit(setUsername)}
                />
                <TextInput
                  placeholder="age"
                  placeholderTextColor={'grey'}
                  style={styles.formStyle}
                  value={age}
                  onChangeText={edit(setAge)}
                />
                <TextInput
                  placeholder="email"
                  placeholderTextColor={'grey'}
                  KeyboardType={'email-address'}
                  InputModeOptions={'email'}
                  textContentType={'emailAddress'}
                  autoCapitalize={'email'}
                  style={styles.formStyle}
                  value={email}
                  onChangeText={edit(setEmail)}
                />
                <TextInput
                  placeholder="password"
                  placeholderTextColor={'grey'}
                  textContentType="password"
                  autoComplete="new-password"
                  secureTextEntry={true}
                  style={styles.formStyle}
                  value={password}
                  onChangeText={edit(setPassword)}
                />

                <InlineMessage testID="signup-error" message={error} style={styles.error} />
                <MyButton
                  dataFlow={signUpUser}
                  text="Signup"
                  buttonType={buttonStyles.buttonThree}
                />

                <MyButton
                  dataFlow={() => setModalVisible(false)}
                  text="Close"
                  buttonType={buttonStyles.buttonThree}
                />
              </ScrollView>
            </View>
          )}

          {/* </View> */}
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
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContainer: {
    backgroundColor: css.palette.secondary500,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    width: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
    elevation: 5,
  },
  scroll: {
    backgroundColor: css.palette.secondary500,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
    elevation: 5,
  },
  modalTitle: {
    justifyContent: 'center',
    alignItems: 'center',
    color: css.palette.primary800,
    fontWeight: 'bold',
    fontFamily: css.typography.fontHeading,
    marginBottom: 5,
  },
  formStyle: {
    width: '100%',
    borderWidth: 2,
    borderColor: '#264143',
    borderRadius: 10,
    padding: 12,
    marginVertical: 10,
    fontSize: 15,
  },

  error: {
    marginVertical: 8,
  },
  lottieAnim: {
    width: '100%',
    height: '100%',
  },

  shadowView: {
    backgroundColor: '#abd1c6',
    borderRadius: 20,
    padding: 20,
    width: '80%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
    elevation: 5,
  },
});
