// SettingsScreen
//
// Sections:
//   - Account             (Personal info, Security)
//   - Culinary profile    (Nutritional goal, Diets, Allergies, Household)
//   - App preferences     (Language, Theme, Location, Silence notifs)
//   - Social              (Invite friends)
//   - About               (Version)
//   - Danger              (Logout, Delete)
//
// Breaking change absorbed: `user.location` is now an object
// `{ coords, region, consent }` server-side. All reads here use
// `user.location?.region`.
//
// Diet read priority: `user.dietRestrictions[]` → fallback to legacy
// `user.settings.diet` (single string). Saving always writes the new
// `dietRestrictions` array via the new PUT /users/profile endpoint.

import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
  Ban,
  Bell,
  ChevronLeft,
  Eye,
  Flag,
  Flame,
  Globe,
  Info,
  Leaf,
  Lock,
  LogOut,
  MapPin,
  Palette,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User as UserIcon,
  Users,
} from 'lucide-react-native';
import { useDispatch, useSelector } from 'react-redux';

import { joinAllergies, replaceLastAllergyTerm, splitAllergies } from '../modules/allergenOptions';
import { patchUserSettings, putUserProfile } from '../modules/recipesApi';
import { profileErrorKey } from '../modules/profileErrors';
import { clearCache as clearRecipeCache } from '../modules/recipeCache';
import { inviteMessage } from '../modules/shareLinks';
import { exitToHome } from '../modules/sessionNavigation';
import { setComments } from '../reducers/comment';
import { clearIngredients } from '../reducers/ingredient';
import { clearPicture } from '../reducers/picture';
import { clearRecipes } from '../reducers/recipe';
import { resetFilters } from '../reducers/recipeFilters';
import { clearFollow } from '../reducers/follow';
import { clearNotifications } from '../reducers/notifications';
import { clearPantry } from '../reducers/pantry';
import { clearScan } from '../reducers/scan';
import { removeUserToStore, updateUserInStore } from '../reducers/user';
import DietMultiSelect from '../components/profile/DietMultiSelect';
import { readDietRestrictions } from '../modules/diets';
import ExpandableSettingsRow from '../components/profile/ExpandableSettingsRow';
import LanguagePickerSheet from '../components/profile/LanguagePickerSheet';
import LocationToggle from '../components/profile/LocationToggle';
import NutritionalGoalPicker from '../components/profile/NutritionalGoalPicker';
import ProfileScreenContainer from '../components/profile/ProfileScreenContainer';
import SettingsRow from '../components/profile/SettingsRow';
import ThemePickerSheet from '../components/profile/ThemePickerSheet';
import AllergenChips from '../components/settings/AllergenChips';
import AllergyTermSuggestions from '../components/settings/AllergyTermSuggestions';
import ExcludedIngredientsEditor from '../components/settings/ExcludedIngredientsEditor';
import TagPreferencesEditor from '../components/settings/TagPreferencesEditor';
import { useTheme, useThemeControls } from '../contexts/ThemeProvider';
import useT from '../i18n/useT';
import { useToast } from '../contexts/ToastProvider';
import InlineMessage from '../components/feedback/InlineMessage';

const ICON_SIZE = 18;

export default function SettingsScreen({ navigation }) {
  const css = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.value);
  const localeMode = useSelector((state) => state?.locale?.value?.lang ?? 'system');
  const { themeKey } = useThemeControls();
  // `version` from app.json, as shipped by the running build or update. Expo Go
  // gives the project's config too, where the native app version would be Expo Go's.
  const appVersion = Constants.expoConfig?.version;

  const [modalKind, setModalKind] = useState(null);
  const [draft, setDraft] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  // Message shown inside the edit modal (a toast would stay hidden under it):
  // a save error, or the unrecognized-allergies warning after a save, which
  // keeps the modal open until "Close".
  const [modalMessage, setModalMessage] = useState(null);
  const { show: showToast } = useToast();

  // Pickers / sheets visibility.
  const [themeSheetVisible, setThemeSheetVisible] = useState(false);
  const [languageSheetVisible, setLanguageSheetVisible] = useState(false);
  const [dietPickerVisible, setDietPickerVisible] = useState(false);
  const [goalPickerVisible, setGoalPickerVisible] = useState(false);

  // Exclusive accordion for the 3 preference rows below the
  // "Culinary profile" section. Null = all collapsed. Holding the state
  // here (not in each row) keeps the "only one open at a time" rule
  // trivial without cross-row coordination.
  const [openSection, setOpenSection] = useState(null);
  const toggleSection = (key) => setOpenSection((prev) => (prev === key ? null : key));

  // Debounced PATCH /users/settings — used by the three preference
  // editors (preferred tags, excluded tags, excluded ingredients). 500ms
  // is enough to coalesce a burst of chip toggles into one network call
  // without making the save feel sluggish. Declared BEFORE the early
  // return below to keep the hook order stable across renders.
  const debouncedSave = useMemo(() => {
    let timer;
    return (partial) => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const res = await patchUserSettings({
            token: user?.token,
            partial,
          });
          if (res?.result) {
            dispatch(updateUserInStore({ settings: res.settings }));
          }
        } catch (err) {
          // Settings save failures are non-blocking: the redux state
          // already holds the user's intent, so the next save attempt
          // will reconcile.
          console.warn('Failed to save settings:', err);
        }
      }, 500);
    };
  }, [user?.token, dispatch]);

  // Must stay above the early-return below so the hook count is stable
  // across renders (logout flips `user` to null, which would otherwise
  // skip this hook on the post-logout render).
  const dietRestrictions = useMemo(() => readDietRestrictions(user), [user]);

  if (!user || !user.token) {
    return null;
  }

  const closeModal = () => {
    setModalKind(null);
    setDraft({});
    setModalMessage(null);
  };

  // Editing a field clears the modal's message.
  const editDraft = (update) => {
    setModalMessage(null);
    setDraft(update);
  };

  // PUT /users/profile: partial update, token in the Authorization header.
  const putUpdate = async (overrides) => {
    setIsSaving(true);
    setModalMessage(null);
    try {
      const data = await putUserProfile({ token: user.token, updates: overrides });
      if (data.result) {
        // Backend now returns `{ result, updated }` with only the changed
        // fields (post-normalisation), so we can dispatch it as-is.
        if (data.updated) dispatch(updateUserInStore(data.updated));
        const notice = modalKind === 'allergies' ? allergyNotice(data, t) : null;
        if (notice) {
          setModalMessage(notice);
        } else {
          closeModal();
        }
      } else {
        setModalMessage({
          type: 'error',
          text: t(profileErrorKey(data.error)),
        });
      }
    } catch {
      setModalMessage({ type: 'error', text: t('common.networkError') });
    } finally {
      setIsSaving(false);
    }
  };

  const preferredTags = user?.settings?.preferredTags || [];
  const excludedTags = user?.settings?.excludedTags || [];
  const excludedIngredients = user?.settings?.excludedIngredients || [];

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem('userToken');
      // Purge the offline recipe cache BEFORE clearing the user from
      // redux. If the dispatch runs first the screen may unmount mid-
      // logout and the cache write is left dangling — the await here
      // guarantees the AsyncStorage cleanup completes first.
      await clearRecipeCache();
      // Leave the tabs first: emptied below, the slices would show the
      // Dashboard and the profile, still mounted, empty for a moment.
      exitToHome(navigation);
      dispatch(removeUserToStore());
      dispatch(clearIngredients());
      dispatch(clearRecipes());
      dispatch(setComments([]));
      dispatch(clearPicture());
      dispatch(clearFollow());
      dispatch(clearNotifications());
      dispatch(clearPantry());
      dispatch(clearScan());
      dispatch(resetFilters());
    } catch {
      showToast({ type: 'error', message: t('common.logoutFailed') });
    }
  };

  const openModal = (kind) => {
    switch (kind) {
      case 'personal':
        setDraft({
          firstname: user.firstname || '',
          lastname: user.lastname || '',
          email: user.email || '',
          age: String(user.age ?? ''),
          bio: user.bio || '',
          // Breaking-change absorption: read from the new object shape.
          region: user.location?.region || '',
          cuisineSpecialty: user.cuisineSpecialty || '',
        });
        break;
      case 'household':
        setDraft({ householdComposition: String(user.settings?.householdComposition ?? 0) });
        break;
      case 'allergies': {
        const { keys, other } = splitAllergies(user.settings?.allergy);
        setDraft({ allergyKeys: keys, allergy: other });
        break;
      }
      default:
        return;
    }
    setModalMessage(null);
    setModalKind(kind);
  };

  const saveModal = () => {
    switch (modalKind) {
      case 'personal':
        return putUpdate({
          firstname: draft.firstname,
          lastname: draft.lastname,
          // Sent only when changed: an account without an email would see the
          // whole save refused as "not valid".
          ...(draft.email !== (user.email || '') ? { email: draft.email } : {}),
          // Same for the age: an account without one sent 0, which the back
          // refuses as "Age out of range", so nothing could be saved.
          ...(draft.age !== String(user.age ?? '') ? { age: Number(draft.age) || 0 } : {}),
          bio: draft.bio,
          // Region is the only field we update inside the location object.
          // Coords + consent are owned by LocationToggle.
          location: { region: draft.region },
          cuisineSpecialty: draft.cuisineSpecialty,
        });
      case 'household':
        return putUpdate({
          settings: {
            householdComposition: Number(draft.householdComposition) || 0,
          },
        });
      case 'allergies':
        return putUpdate({
          settings: { allergy: joinAllergies(draft.allergyKeys, draft.allergy) },
        });
      default:
        return undefined;
    }
  };

  const confirmLogout = () =>
    Alert.alert(t('common.logoutTitle'), t('common.logoutMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.logoutTitle'), style: 'destructive', onPress: handleLogout },
    ]);

  // Not built yet: an info, not a dialog with a single button.
  const confirmDelete = () =>
    showToast({ type: 'info', title: t('common.deleteTitle'), message: t('common.deleteMessage') });

  const handleInvite = async () => {
    try {
      await Share.share({ message: inviteMessage(t) });
    } catch {
      // Cancel is silent.
    }
  };

  const householdValue = user.settings?.householdComposition || 0;
  const allergyCount = user.settings?.allergy?.length || 0;
  const goalLabelKey = user?.nutritionalGoal
    ? `settings.nutritionalGoals.${user.nutritionalGoal}`
    : 'settings.nutritionalGoals.none';

  const dietSummary =
    dietRestrictions.length === 0
      ? t('settings.diets.noneSelected')
      : dietRestrictions.map((k) => t(`settings.diets.${k}`, { defaultValue: k })).join(', ');

  const languageLabel =
    localeMode === 'fr'
      ? t('settings.language.french')
      : localeMode === 'en'
        ? t('settings.language.english')
        : t('settings.language.system');

  const themeLabel = t(`settings.theme.${themeKey}`, { defaultValue: themeKey });

  const locationConsent = !!user.location?.consent;

  const iconColor = css.palette.neutral900;
  const dangerIconColor = css.palette.error;

  return (
    <>
      <ProfileScreenContainer
        header={
          <View
            style={[
              styles.header,
              {
                backgroundColor: css.palette.surfaceCard,
                borderBottomColor: css.palette.neutral200,
                paddingVertical: css.spacing.cardGap,
                paddingHorizontal: css.spacing.cardGap,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              hitSlop={8}
              style={styles.backBtn}
            >
              <ChevronLeft size={22} color={iconColor} />
            </TouchableOpacity>
            <Text
              style={[
                styles.headerTitle,
                {
                  fontFamily: css.typography.fontHeading,
                  fontSize: css.typography.h4Size,
                  lineHeight: css.typography.h4Line,
                  color: css.palette.neutral900,
                },
              ]}
            >
              {t('settings.title')}
            </Text>
            <View style={styles.headerSpacer} />
          </View>
        }
      >
        <SectionHeader css={css}>{t('settings.sections.account')}</SectionHeader>
        <SettingsRow
          icon={<UserIcon size={ICON_SIZE} color={iconColor} />}
          label={t('settings.account.personal')}
          onPress={() => openModal('personal')}
          testID="settings-personal"
        />
        <SettingsRow
          icon={<Eye size={ICON_SIZE} color={iconColor} />}
          label={t('settings.account.publicProfile')}
          onPress={() => navigation.navigate('PublicProfile', { username: user.username })}
          testID="settings-public-profile"
        />
        <SettingsRow
          icon={<Lock size={ICON_SIZE} color={iconColor} />}
          label={t('settings.account.security')}
          value={t('common.comingSoon')}
          onPress={() => showToast({ type: 'info', message: t('common.comingSoon') })}
        />

        <SectionHeader css={css}>{t('settings.sections.culinary')}</SectionHeader>
        <SettingsRow
          icon={<Flame size={ICON_SIZE} color={iconColor} />}
          label={t('settings.culinary.nutritionalGoal')}
          value={t(goalLabelKey)}
          onPress={() => setGoalPickerVisible(true)}
        />
        <SettingsRow
          icon={<Leaf size={ICON_SIZE} color={iconColor} />}
          label={t('settings.culinary.diets')}
          value={dietSummary}
          onPress={() => setDietPickerVisible(true)}
        />
        <SettingsRow
          icon={<Flag size={ICON_SIZE} color={iconColor} />}
          label={t('settings.culinary.allergies')}
          value={String(allergyCount)}
          onPress={() => openModal('allergies')}
        />
        <SettingsRow
          icon={<Users size={ICON_SIZE} color={iconColor} />}
          label={t('settings.culinary.household')}
          value={`${householdValue}`}
          onPress={() => openModal('household')}
        />

        <ExpandableSettingsRow
          icon={<ThumbsUp size={ICON_SIZE} color={iconColor} />}
          label={t('settings.preferredTags.title')}
          value={preferredTags.length}
          expanded={openSection === 'preferred'}
          onToggle={() => toggleSection('preferred')}
        >
          <TagPreferencesEditor
            variant="preferred"
            value={preferredTags}
            onChange={(v) => debouncedSave({ preferredTags: v })}
          />
        </ExpandableSettingsRow>
        <ExpandableSettingsRow
          icon={<ThumbsDown size={ICON_SIZE} color={iconColor} />}
          label={t('settings.excludedTags.title')}
          value={excludedTags.length}
          expanded={openSection === 'excludedTags'}
          onToggle={() => toggleSection('excludedTags')}
        >
          <TagPreferencesEditor
            variant="excluded"
            value={excludedTags}
            onChange={(v) => debouncedSave({ excludedTags: v })}
          />
        </ExpandableSettingsRow>
        <ExpandableSettingsRow
          icon={<Ban size={ICON_SIZE} color={iconColor} />}
          label={t('settings.excludedIngredients.title')}
          value={excludedIngredients.length}
          expanded={openSection === 'excludedIngredients'}
          onToggle={() => toggleSection('excludedIngredients')}
        >
          <ExcludedIngredientsEditor
            value={excludedIngredients}
            onChange={(v) => debouncedSave({ excludedIngredients: v })}
          />
        </ExpandableSettingsRow>

        <SectionHeader css={css}>{t('settings.sections.appPreferences')}</SectionHeader>
        <SettingsRow
          icon={<Globe size={ICON_SIZE} color={iconColor} />}
          label={t('settings.appPrefs.language')}
          value={languageLabel}
          onPress={() => setLanguageSheetVisible(true)}
        />
        <SettingsRow
          icon={<Palette size={ICON_SIZE} color={iconColor} />}
          label={t('settings.appPrefs.theme')}
          value={themeLabel}
          onPress={() => setThemeSheetVisible(true)}
        />
        <View
          style={[
            styles.toggleRow,
            {
              backgroundColor: css.palette.surfaceCard,
              borderBottomColor: css.palette.neutral200,
              paddingVertical: 14,
              paddingHorizontal: 16,
            },
          ]}
        >
          <View style={styles.toggleIcon}>
            <MapPin size={ICON_SIZE} color={iconColor} />
          </View>
          <Text
            style={{
              flex: 1,
              fontFamily: css.typography.fontUI,
              fontSize: css.typography.bodySmSize,
              color: css.palette.neutral900,
            }}
          >
            {t('settings.appPrefs.location')}
          </Text>
          <Text
            style={{
              fontFamily: css.typography.fontUI,
              fontSize: css.typography.h6Size,
              color: css.palette.neutral500,
              marginRight: 8,
            }}
          >
            {locationConsent
              ? t('settings.appPrefs.locationOn')
              : t('settings.appPrefs.locationOff')}
          </Text>
          <LocationToggle />
        </View>
        <SettingsRow
          icon={<Bell size={ICON_SIZE} color={iconColor} />}
          label={t('settings.appPrefs.notifications')}
          value={t('common.comingSoon')}
          onPress={() => showToast({ type: 'info', message: t('common.comingSoon') })}
        />

        <SectionHeader css={css}>{t('settings.sections.social')}</SectionHeader>
        <SettingsRow
          icon={<Users size={ICON_SIZE} color={iconColor} />}
          label={t('settings.socialSection.invite')}
          onPress={handleInvite}
        />

        <SectionHeader css={css}>{t('settings.sections.about')}</SectionHeader>
        <SettingsRow
          icon={<Info size={ICON_SIZE} color={iconColor} />}
          label={t('settings.about.version')}
          value={appVersion ? t('settings.about.appVersion', { version: appVersion }) : undefined}
          onPress={() => showToast({ type: 'info', message: t('common.comingSoon') })}
        />

        <SectionHeader css={css}>{t('settings.sections.danger')}</SectionHeader>
        <SettingsRow
          icon={<LogOut size={ICON_SIZE} color={dangerIconColor} />}
          label={t('settings.danger.logout')}
          danger
          onPress={confirmLogout}
        />
        <SettingsRow
          icon={<Trash2 size={ICON_SIZE} color={dangerIconColor} />}
          label={t('settings.danger.delete')}
          danger
          onPress={confirmDelete}
        />

        <View style={[styles.bottomPadding, { height: css.spacing.lg }]} />

        <ThemePickerSheet visible={themeSheetVisible} onClose={() => setThemeSheetVisible(false)} />
        <LanguagePickerSheet
          visible={languageSheetVisible}
          onClose={() => setLanguageSheetVisible(false)}
        />
        <DietMultiSelect visible={dietPickerVisible} onClose={() => setDietPickerVisible(false)} />
        <NutritionalGoalPicker
          visible={goalPickerVisible}
          onClose={() => setGoalPickerVisible(false)}
        />
      </ProfileScreenContainer>
      {/* Outside the container's ScrollView: a <Modal> stays its child in the
          React tree, and that ScrollView would take the first tap to dismiss
          the keyboard, so "Save" or a suggestion needed two taps. */}
      {modalKind ? (
        <EditModal
          schemaKind={modalKind}
          draft={draft}
          setDraft={editDraft}
          message={modalMessage}
          isSaving={isSaving}
          onSave={saveModal}
          onClose={closeModal}
          css={css}
          t={t}
        />
      ) : null}
    </>
  );
}

function SectionHeader({ children, css }) {
  return (
    <Text
      style={[
        styles.sectionHeader,
        {
          fontFamily: css.typography.fontUI,
          fontSize: css.typography.h6Size,
          lineHeight: css.typography.h6Line,
          color: css.palette.primary800,
          paddingTop: css.spacing.lg,
          paddingBottom: css.spacing.sm,
          paddingHorizontal: css.spacing.md,
          backgroundColor: css.palette.surface,
        },
      ]}
    >
      {children}
    </Text>
  );
}

function EditModal({ schemaKind, draft, setDraft, message, isSaving, onSave, onClose, css, t }) {
  const schema = useMemo(() => buildSchema(schemaKind, t), [schemaKind, t]);
  // The allergy suggestions sit at the bottom of the scroll area, under the
  // keyboard once it opens: scroll them into view as they appear.
  const scrollRef = useRef(null);
  const showSuggestions = () => scrollRef.current?.scrollToEnd({ animated: true });
  if (!schema) return null;
  // Saved, with a notice to read: only "Close" is left.
  const savedWithNotice = message?.type === 'warning' || message?.type === 'info';

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.modalOverlay, { backgroundColor: css.palette.overlayDark }]}
        behavior="padding"
      >
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: css.palette.surfaceCard,
              borderRadius: css.radius.lg,
              padding: css.spacing.md,
              ...css.shadow.card,
            },
          ]}
        >
          <Text
            style={[
              styles.modalTitle,
              {
                fontFamily: css.typography.fontHeading,
                fontSize: css.typography.h4Size,
                lineHeight: css.typography.h4Line,
                color: css.palette.neutral900,
                marginBottom: css.spacing.sm,
              },
            ]}
          >
            {schema.title}
          </Text>
          <ScrollView
            ref={scrollRef}
            style={styles.modalScroll}
            contentContainerStyle={[styles.modalScrollContent, { paddingBottom: css.spacing.sm }]}
            keyboardShouldPersistTaps="handled"
          >
            {schemaKind === 'allergies' ? (
              <View style={[styles.fieldWrap, { marginBottom: css.spacing.cardGap }]}>
                <AllergenChips
                  value={draft.allergyKeys}
                  onChange={(allergyKeys) => setDraft((d) => ({ ...d, allergyKeys }))}
                />
              </View>
            ) : null}
            {schema.fields.map(({ key, label, multiline, ...rest }) => (
              <View key={key} style={[styles.fieldWrap, { marginBottom: css.spacing.cardGap }]}>
                <Text
                  style={[
                    styles.fieldLabel,
                    {
                      fontFamily: css.typography.fontUI,
                      fontSize: css.typography.h6Size,
                      lineHeight: css.typography.h6Line,
                      color: css.palette.neutral700,
                      marginBottom: css.spacing.xs,
                    },
                  ]}
                >
                  {label}
                </Text>
                <TextInput
                  style={[
                    styles.fieldInput,
                    {
                      borderColor: css.palette.neutral300,
                      borderRadius: css.radius.sm,
                      paddingVertical: css.spacing.sm,
                      paddingHorizontal: css.spacing.cardGap,
                      fontFamily: css.typography.fontBody,
                      fontSize: css.typography.bodySmSize,
                      lineHeight: css.typography.bodySmLine,
                      color: css.palette.neutral900,
                      backgroundColor: css.palette.surface,
                    },
                    multiline && styles.fieldInputMultiline,
                  ]}
                  placeholderTextColor={css.input.placeholderColor}
                  multiline={multiline}
                  accessibilityLabel={label}
                  testID={`settings-field-${key}`}
                  value={draft[key]}
                  onChangeText={(v) => setDraft((d) => ({ ...d, [key]: v }))}
                  {...rest}
                />
                {key === 'allergy' ? (
                  <View style={{ marginTop: css.spacing.xs }}>
                    <AllergyTermSuggestions
                      text={draft.allergy}
                      onShown={showSuggestions}
                      onPick={(name) =>
                        setDraft((d) => ({
                          ...d,
                          allergy: replaceLastAllergyTerm(d.allergy, name),
                        }))
                      }
                    />
                  </View>
                ) : null}
              </View>
            ))}
          </ScrollView>
          <InlineMessage
            testID="settings-modal-message"
            type={message?.type}
            title={message?.title}
            message={message?.text}
            // The bottom margin exists only with a message: it keeps the
            // buttons off it, as the fields above keep their own gap.
            style={{ marginTop: css.spacing.sm, marginBottom: css.spacing.sm }}
          />
          <View style={[styles.modalActions, { marginTop: css.spacing.sm }]}>
            {savedWithNotice ? (
              <ModalButton primary label={t('common.close')} onPress={onClose} css={css} />
            ) : (
              <>
                <ModalButton label={t('common.cancel')} onPress={onClose} css={css} />
                <ModalButton
                  primary
                  label={t('common.save')}
                  testID="settings-modal-save"
                  text={isSaving ? t('common.saving') : t('common.save')}
                  onPress={onSave}
                  disabled={isSaving}
                  css={css}
                />
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Button of the edit modal: primary (filled) or secondary (outlined).
function ModalButton({
  label,
  text = label,
  onPress,
  primary = false,
  disabled = false,
  css,
  testID,
}) {
  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.modalBtn,
        {
          borderRadius: css.radius.pill,
          paddingHorizontal: css.spacing.lg,
          paddingVertical: css.spacing.sm,
          marginLeft: css.spacing.sm,
          opacity: disabled ? 0.6 : 1,
        },
        primary
          ? { backgroundColor: css.palette.neutral900 }
          : { borderColor: css.palette.neutral300, borderWidth: 1 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text
        style={{
          fontFamily: css.typography.fontUI,
          color: primary ? css.text.inverse : css.palette.neutral900,
          fontWeight: primary ? '600' : '500',
        }}
      >
        {text}
      </Text>
    </TouchableOpacity>
  );
}

// What a saved allergy list does with its free terms, the ones outside the 14
// allergens: a term an ingredient of the catalog carries hides its recipes; a
// term no ingredient carries hides almost nothing (the catalog is in English),
// which deserves a warning. Null when the list holds no free term.
function allergyNotice(data, t) {
  const matched = data.matchedAllergies ?? [];
  const unknown = data.unrecognizedAllergies ?? [];
  const matchedText =
    matched.length > 0
      ? t('settings.modals.allergiesMatchedMessage', { terms: matched.join(', ') })
      : null;
  if (unknown.length > 0) {
    const unknownText = t('settings.modals.allergiesUnknownMessage', { terms: unknown.join(', ') });
    return {
      type: 'warning',
      title: t('settings.modals.allergiesUnknownTitle'),
      text: matchedText ? `${unknownText}\n\n${matchedText}` : unknownText,
    };
  }
  if (matchedText) {
    return { type: 'info', title: t('settings.modals.allergiesMatchedTitle'), text: matchedText };
  }
  return null;
}

// Schema factory keeps i18n keys close to the modal definitions.
function buildSchema(kind, t) {
  switch (kind) {
    case 'personal':
      return {
        title: t('settings.modals.personalTitle'),
        fields: [
          { key: 'firstname', label: t('settings.modals.fields.firstname') },
          { key: 'lastname', label: t('settings.modals.fields.lastname') },
          {
            key: 'email',
            label: t('settings.modals.fields.email'),
            keyboardType: 'email-address',
            autoCapitalize: 'none',
          },
          { key: 'age', label: t('settings.modals.fields.age'), keyboardType: 'numeric' },
          { key: 'bio', label: t('settings.modals.fields.bio'), multiline: true },
          { key: 'region', label: t('settings.modals.fields.region') },
          { key: 'cuisineSpecialty', label: t('settings.modals.fields.cuisineSpecialty') },
        ],
      };
    case 'household':
      return {
        title: t('settings.modals.householdTitle'),
        fields: [
          {
            key: 'householdComposition',
            label: t('settings.modals.householdLabel'),
            keyboardType: 'numeric',
          },
        ],
      };
    case 'allergies':
      return {
        title: t('settings.modals.allergiesTitle'),
        fields: [
          {
            key: 'allergy',
            label: t('settings.modals.allergiesLabel'),
            placeholder: t('settings.modals.allergiesPlaceholder'),
          },
        ],
      };
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '600',
  },
  headerSpacer: { width: 44 },

  sectionHeader: {
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderBottomWidth: 1,
  },
  toggleIcon: {
    marginRight: 14,
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },

  bottomPadding: {},

  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modalCard: {
    width: '90%',
    maxWidth: 480,
    maxHeight: '85%',
  },
  modalTitle: { fontWeight: '600' },
  modalScroll: { flexGrow: 0 },
  modalScrollContent: {},
  fieldWrap: {},
  fieldLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  fieldInput: {
    borderWidth: 1,
  },
  fieldInputMultiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
