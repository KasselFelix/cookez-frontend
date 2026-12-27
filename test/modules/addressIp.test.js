// No silent fallback to the production API.
// Without EXPO_PUBLIC_API_URL, modules/addressIp.js throws, and metro.config.js
// refuses to start, so `expo start`, `expo export`, `eas update` and release
// builds stop before any bundle. Under Jest, babel-preset-expo does not inline
// the variable: it is read when the module loads (test/setupEnv.js sets it).

const saved = process.env.EXPO_PUBLIC_API_URL;

/** @param {string | undefined} value */
const setApiUrl = (value) => {
  if (value === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = value;
};

afterEach(() => setApiUrl(saved));

const load = (path) => {
  let mod;
  jest.isolateModules(() => {
    mod = require(path);
  });
  return mod;
};

describe('modules/addressIp', () => {
  it('is the API URL the environment gives', () => {
    setApiUrl('http://10.0.2.2:3000');
    expect(load('../../modules/addressIp').default).toBe('http://10.0.2.2:3000');
  });

  it.each([[undefined], [''], ['   ']])(
    'throws an explicit error without the variable (%p)',
    (value) => {
      setApiUrl(value);
      expect(() => load('../../modules/addressIp')).toThrow(/EXPO_PUBLIC_API_URL/);
    },
  );

  it('resolves metro:3000 against the address the device reaches Metro on', () => {
    setApiUrl('metro:3000');
    jest.doMock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: { hostUri: '192.168.1.20:8081' } },
    }));
    try {
      expect(load('../../modules/addressIp').default).toBe('http://192.168.1.20:3000');
    } finally {
      jest.dontMock('expo-constants');
    }
  });

  // A development build has no Expo manifest: the address comes from the URL
  // its bundle was loaded from (the native SourceCode module).
  describe('in a development build, without hostUri', () => {
    const withSourceCode = (scriptURL) => {
      jest.doMock('expo-constants', () => ({ __esModule: true, default: { expoConfig: {} } }));
      // isolateModules loads its own react-native: mocked, with the real one
      // behind it for everything else.
      jest.doMock('react-native', () =>
        Object.setPrototypeOf(
          {
            TurboModuleRegistry: {
              get: (name) =>
                name === 'SourceCode' ? { getConstants: () => ({ scriptURL }) } : null,
            },
            NativeModules: {},
          },
          jest.requireActual('react-native'),
        ),
      );
    };
    afterEach(() => {
      jest.dontMock('expo-constants');
      jest.dontMock('react-native');
    });

    it('reads the development server from the bundle URL', () => {
      setApiUrl('metro:3000');
      withSourceCode('http://192.168.1.37:8081/index.bundle?platform=android&dev=true');
      expect(load('../../modules/addressIp').default).toBe('http://192.168.1.37:3000');
    });

    it('throws when the bundle came from no development server', () => {
      setApiUrl('metro:3000');
      withSourceCode('file:///data/user/0/com.v2.cookez/files/index.android.bundle');
      expect(() => load('../../modules/addressIp')).toThrow(/development server/);
    });
  });

  it('is set for the whole suite by test/setupEnv.js', () => {
    expect(saved).toBe('https://api.invalid');
  });
});

describe('metro.config.js', () => {
  jest.mock('expo/metro-config', () => ({ getDefaultConfig: () => ({ resolver: {} }) }));

  // A failed assertion must not leave a console spy behind.
  afterEach(() => jest.restoreAllMocks());

  it.each([[undefined], [''], ['   ']])('refuses to start without the variable (%p)', (value) => {
    const printed = jest.spyOn(console, 'error').mockImplementation(() => {});
    setApiUrl(value);
    expect(() => load('../../metro.config')).toThrow(/EXPO_PUBLIC_API_URL/);
    // Printed too, since Metro's import() retry hides the error on Windows.
    expect(printed).toHaveBeenCalledWith(expect.stringMatching(/^EXPO_PUBLIC_API_URL is not set/));
  });

  describe('metro:<port>', () => {
    const savedArgv = process.argv;
    afterEach(() => {
      process.argv = savedArgv;
    });

    it('is accepted by the development server, which says what the device will call', () => {
      const logged = jest.spyOn(console, 'log').mockImplementation(() => {});
      process.argv = ['node', 'expo', 'start', '--dev-client'];
      setApiUrl('metro:3000');
      expect(load('../../metro.config')).toEqual({ resolver: {} });
      expect(logged).toHaveBeenCalledWith(expect.stringMatching(/metro:3000 .*port 3000/));
    });

    // eas update runs `expo export`; a release build bundles with `expo export:embed`.
    it.each([['export'], ['export:embed']])(
      'stops `expo %s`, which has no Metro behind it',
      (cmd) => {
        const printed = jest.spyOn(console, 'error').mockImplementation(() => {});
        process.argv = ['node', 'expo', cmd, '--platform', 'android'];
        setApiUrl('metro:3000');
        expect(() => load('../../metro.config')).toThrow(/development server/);
        expect(printed).toHaveBeenCalledWith(expect.stringMatching(/development server/));
      },
    );

    // Written with a scheme, the shorthand becomes a host named "metro" that
    // no device reaches: every request failed on an iPhone (2026-12-08).
    it.each([
      ['http://metro:3000', 'metro:3000'],
      ['HTTP://Metro:4000/', 'metro:4000'],
    ])('warns that %p is not the shorthand', (value, shorthand) => {
      jest.spyOn(console, 'log').mockImplementation(() => {});
      const warned = jest.spyOn(console, 'warn').mockImplementation(() => {});
      process.argv = ['node', 'expo', 'start'];
      setApiUrl(value);
      load('../../metro.config');
      expect(warned).toHaveBeenCalledWith(
        expect.stringContaining(`EXPO_PUBLIC_API_URL=${shorthand}`),
      );
    });

    it('does not warn for the shorthand itself', () => {
      jest.spyOn(console, 'log').mockImplementation(() => {});
      const warned = jest.spyOn(console, 'warn').mockImplementation(() => {});
      process.argv = ['node', 'expo', 'start'];
      setApiUrl('metro:3000');
      load('../../metro.config');
      expect(warned).not.toHaveBeenCalled();
    });

    it('lets an export with a full URL through', () => {
      jest.spyOn(console, 'log').mockImplementation(() => {});
      process.argv = ['node', 'expo', 'export'];
      setApiUrl('https://api.invalid');
      expect(load('../../metro.config')).toEqual({ resolver: {} });
    });
  });

  it('returns the Expo default config when the variable is set', () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    setApiUrl('https://api.invalid');
    expect(load('../../metro.config')).toEqual({ resolver: {} });
  });

  // The guard checks only that the variable is there, and
  // the front's local env file targets production. Metro now prints the URL it
  // bundles, and warns when that URL is the production API.
  describe('prints the API URL it bundles', () => {
    const run = (value) => {
      const logged = jest.spyOn(console, 'log').mockImplementation(() => {});
      const warned = jest.spyOn(console, 'warn').mockImplementation(() => {});
      setApiUrl(value);
      load('../../metro.config');
      return { logged, warned };
    };

    it('prints the trimmed URL, without a warning for a non-production API', () => {
      const { logged, warned } = run('  http://10.0.2.2:3000 ');
      expect(logged).toHaveBeenCalledWith('Metro: EXPO_PUBLIC_API_URL = http://10.0.2.2:3000');
      expect(warned).not.toHaveBeenCalled();
    });

    it.each([
      ['https://cookez-backend.vercel.app'],
      ['https://cookez-backend.vercel.app/'],
      ['HTTPS://Cookez-Backend.Vercel.App'],
      ['https://cookez-backend.vercel.app./'],
    ])('warns when the URL is the production API (%p)', (value) => {
      const { logged, warned } = run(value);
      expect(logged).toHaveBeenCalledWith(`Metro: EXPO_PUBLIC_API_URL = ${value}`);
      expect(warned).toHaveBeenCalledWith(expect.stringMatching(/^!! PRODUCTION API/));
    });

    // Code review of the ship: a log must not carry credentials or a secret
    // query, even if the URL holds one.
    it.each([
      ['https://user:secret@api.example.com/v1', 'https://api.example.com/v1'],
      ['https://api.example.com/v1?key=secret#frag', 'https://api.example.com/v1'],
    ])('prints %p without its credentials, query or fragment', (value, printed) => {
      const { logged } = run(value);
      expect(logged).toHaveBeenCalledWith(`Metro: EXPO_PUBLIC_API_URL = ${printed}`);
      expect(JSON.stringify(logged.mock.calls)).not.toMatch(/secret|user|frag/);
    });

    it.each([
      ['https://cookez-backend.vercel.app.evil.com'],
      ['https://my-cookez-backend.vercel.app'],
      ['not a url'],
    ])('does not warn for another host or an invalid URL (%p)', (value) => {
      const { warned } = run(value);
      expect(warned).not.toHaveBeenCalled();
    });
  });
});
