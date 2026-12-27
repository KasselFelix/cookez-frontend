import { useState, useEffect } from 'react';
import { Modal, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDispatch, useSelector } from 'react-redux';
import addressIp from '../modules/addressIp';
import { enterApp } from '../modules/sessionNavigation';
import { storeToken } from '../modules/sessionToken';
import { addUserToStore } from '../reducers/user';
import buttonStyles from '../styles/Button';
import css from '../styles/Global';
import MyButton from './MyButton';
import InlineMessage from './feedback/InlineMessage';
import useT from '../i18n/useT';
import LottieView from 'lottie-react-native';

export default function SignIn({ navigation }) {
  // signin states for the signin inputs & the modal
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  // hook state to launch the animation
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
  const user = useSelector((state) => state.user.value);

  // funtion to handle the signin
  const handleSignin = async () => {
    // Optionnel : ajouter un état "isLoading" ici
    setError('');
    try {
      const response = await fetch(`${addressIp}/users/signin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password: password,
        }),
      });

      // Too many attempts: the API's 429 is JSON with an English error, the
      // firewall's is plain text. Both get the same translated message.
      if (response.status === 429) {
        setError(t('auth.tooManySignIns'));
        return;
      }
      const data = await response.json();
      if (data.result) {
        setSubmitted(true);
        // In the store first: a refused token being removed meanwhile must see
        // the new session, or it would sign it out.
        dispatch(addUserToStore(data.userLogged));
        await storeToken(data.userLogged.token);
      } else {
        setError(data.error || t('common.error'));
      }
    } catch (error) {
      console.error('Sign-in failed:', error.message);
      setError(t('common.networkError'));
    }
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
        text={'SIGN IN'}
        testID="login-open"
        buttonType={buttonStyles.buttonOne}
      />
      <Modal visible={modalVisible} onRequestClose={handleBack} animationType="fade" transparent>
        <View style={styles.modal}>
          {submitted ? (
            <LottieView
              testID="login-success"
              source={require('../assets/animation/Animation - 1723553895120.json')}
              autoPlay
              loop={false}
              onAnimationFinish={handleAnimationFinish}
              style={styles.lottieAnim}
            />
          ) : (
            <View style={styles.modalContainer}>
              <View style={styles.shadowView}>
                <TextInput
                  testID="login-username"
                  placeholder="username"
                  placeholderTextColor={'grey'}
                  style={styles.formStyle}
                  value={username}
                  onChangeText={edit(setUsername)}
                />
                <TextInput
                  testID="login-password"
                  placeholder="password"
                  placeholderTextColor={'grey'}
                  textContentType="password"
                  secureTextEntry={true}
                  style={styles.formStyle}
                  value={password}
                  onChangeText={edit(setPassword)}
                />
                <InlineMessage testID="login-error" message={error} style={styles.error} />
                <MyButton
                  dataFlow={handleSignin}
                  text="Signin"
                  testID="login-submit"
                  buttonType={buttonStyles.buttonThree}
                />
                <MyButton
                  dataFlow={() => setModalVisible(false)}
                  text="Close"
                  buttonType={buttonStyles.buttonThree}
                />
              </View>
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
  shadowView: {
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

  // modalContainerhover:{
  //   scale:'1.3',
  // },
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
});
