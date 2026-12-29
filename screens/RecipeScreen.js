import { FontAwesome } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated as RNAnimated,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Animatable from 'react-native-animatable';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { setRecipeDetail, updateRecipeVote } from '../reducers/recipe';
import { setRecipeVote, toggleFavorite } from '../reducers/user';
// MODULES
import addressIp from '../modules/addressIp';
import { areCommentsLoaded } from '../modules/commentThreads';
import { userRecipeVote } from '../modules/commentVotes';
import { enterApp, exitToHome } from '../modules/sessionNavigation';
import { jsonAuthHeaders } from '../modules/authHeaders';
import { guardSession } from '../modules/sessionExpiry';
import { recordRecipeView } from '../modules/session';
import { isMarkedFor, isRecipeComplete } from '../modules/recipeDetail';
import { fetchRecipeDetail } from '../modules/recipesApi';
import { filtersKey } from '../modules/userFilters';
import { useTheme } from '../contexts/ThemeProvider';
import useT from '../i18n/useT';
import { resolveLocale } from '../i18n';
import { flagForOriginName, localizedCountryName } from '../modules/countries';
import { formatQuantity } from '../modules/units';
import { convertToBaseUnit } from '../modules/unitConversion';
// COMPONENTS
import { useAuthGate } from '../contexts/AuthGateProvider';
import HeroImageParallax from '../components/recipe/HeroImageParallax';
import StickyHeader, { STICKY_HEADER_HEIGHT } from '../components/recipe/StickyHeader';
import ActionRow from '../components/recipe/ActionRow';
import CommentsSection from '../components/recipe/CommentsSection';
import CommentSheet from '../components/recipe/CommentSheet';
import FloatingFAB, { FAB_ROOM } from '../components/recipe/FloatingFAB';
import ServingsStepper from '../components/recipeFilters/ServingsStepper';
import NutritionPill from '../components/recipe/NutritionPill';
import NutritionSheet from '../components/recipe/NutritionSheet';
import ExpiryAlert from '../components/recipe/ExpiryAlert';
import ShoppingList from '../components/recipe/ShoppingList';
import SeasonalBadge from '../components/result/SeasonalBadge';
import RecipeVideoButton from '../components/recipe/RecipeVideoButton';
import { hasDuration } from '../modules/recipeDuration';
import useCommentVote from '../hooks/useCommentVote';
import useScrollToLine from '../hooks/useScrollToLine';
import { navigateToProfile } from '../modules/profileNavigation';
import { resolveRecipeImageSource } from '../modules/recipeImage';
import { resolveVideoUrl } from '../modules/recipeVideo';
import { groupIngredients, withoutBlockedMembers } from '../modules/ingredientGroups';

const NUTRITION_ORDER = ['calories', 'proteins', 'carbs', 'fat', 'fibers'];

/**
 * RecipeScreen — 2026 redesign
 * Single-source-of-truth: comments live in Redux (state.recipe.value[].comments).
 *
 * Architecture:
 *   <Animated.ScrollView>
 *     <HeroImageParallax />
 *     <ContentCard>
 *       <Meta /> <ActionRow /> <Sections />
 *     </ContentCard>
 *     <CommentsSection />
 *   </Animated.ScrollView>
 *   <StickyHeader />              // glassmorphism, fades in on scroll, sets the status bar
 *   <FloatingFAB />               // composer entry
 *   <CommentSheet />              // write, reply, edit: over the whole app
 */
export default function RecipeScreen({ route, navigation }) {
  const css = useTheme();
  const styles = makeStyles(css);

  const { recipe: navRecipe = {}, fromRecipeSearch = false } = route.params ?? {};
  const selectedRecipeId = navRecipe._id;

  // Always read recipe from Redux — guarantees comments stay in sync after add/vote
  const recipe = useSelector(
    (state) => state.recipe.value.find((r) => r._id === selectedRecipeId) ?? navRecipe,
    shallowEqual,
  );

  const user = useSelector((state) => state.user.value);
  // Pantry = inventory user entré depuis RecapScreen. Source de vérité
  // pour le possédé — utilisé par le memo shoppingList pour calculer la
  // différence (required - possessed) sans dépendre du snapshot backend.
  const pantry = useSelector((state) => state.ingredient.value, shallowEqual);
  const dispatch = useDispatch();
  const t = useT();
  // Effective language for the origin names ('system' follows the phone).
  const lang = resolveLocale(useSelector((state) => state?.locale?.value?.lang ?? 'system'));
  const { requireAuth } = useAuthGate();
  const voteOnComment = useCommentVote(selectedRecipeId);

  useEffect(() => {
    if (!user?.token || !recipe?._id) return;
    recordRecipeView(user.token, recipe._id);
  }, [user?.token, recipe?._id]);

  // Opened from the Dashboard, the profile or CommentScreen, the recipe lacks
  // its populated ingredients (kcal pill, units, shopping list) or comments:
  // load the full recipe once and merge it into the slice. A recipe from
  // ResultScreen is already complete and keeps its search-only fields.
  //
  // Load it again when its ingredients were marked for other allergies or diets
  // than the user's: opened as a guest before signing in, or before they
  // changed them.
  const userFiltersKey = filtersKey(user);
  const isMarked = isMarkedFor(recipe, userFiltersKey);
  const needsDetail = Boolean(selectedRecipeId) && !(isRecipeComplete(recipe) && isMarked);
  const [isLoadingDetail, setIsLoadingDetail] = useState(needsDetail);
  // One more each time it is asked for again, after a load that failed.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!needsDetail) {
      setIsLoadingDetail(false);
      return undefined;
    }
    const controller = new AbortController();
    setIsLoadingDetail(true);
    fetchRecipeDetail({
      token: user?.token,
      recipeId: selectedRecipeId,
      signal: controller.signal,
    })
      .then((detail) => {
        if (detail && !controller.signal.aborted) {
          // Without the server's word on the marks, no key: the recipe shows,
          // the shopping list stays hidden for a user who excludes something.
          const _filtersKey = detail.isMarked ? userFiltersKey : undefined;
          dispatch(setRecipeDetail({ ...detail.recipe, _filtersKey }));
        }
      })
      .catch((error) => {
        // React Native rejects an aborted request with its own error ("Fetch
        // request has been canceled"), not always an AbortError.
        if (!controller.signal.aborted) {
          console.error('RecipeScreen.fetchRecipeDetail:', error?.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingDetail(false);
      });
    return () => controller.abort();
    // Once per opened recipe and set of filters: a failed load is not retried
    // in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRecipeId, userFiltersKey, attempt]);
  const loadDetailAgain = () => {
    setIsLoadingDetail(true);
    setAttempt((count) => count + 1);
  };

  // Servings local au RecipeScreen — découplé de Redux pour ne PAS
  // déclencher de re-fetch côté ResultScreen (qui a currentServings dans
  // ses deps et relancerait la recherche en arrière-plan, avec les champs
  // des préférences recalculés pour d'autres portions). Cap à 999 (UX, pas de perf).
  //
  // Cascade de seed :
  //   1. fromRecipeSearch=true (entrée depuis ResultScreen) → `currentServings`
  //      de Redux (la stepper que l'user vient de régler sur RecapScreen)
  //   2. user loggué avec householdComposition > 0 → cette HH (compo de foyer)
  //   3. Fallback : `recipe.servings` (auteur) puis 1
  // Le seed est lu une seule fois (initializer de useState), donc les
  // changements futurs de Redux ne re-rendent pas ce screen.
  const userServings = useSelector((state) => state.recipeFilters?.value?.currentServings ?? null);
  const householdComposition = useSelector(
    (state) => state.user?.value?.settings?.householdComposition ?? null,
  );
  // Capture la source du seed initial — utilisé pour afficher le badge
  // "Ajusté pour votre foyer (×N)" quand le seed vient de HH. Source figée
  // au mount, ne change pas si l'user manipule la stepper ensuite.
  const [seedSource] = useState(() => {
    if (fromRecipeSearch && userServings) return 'search';
    const hh = Number(householdComposition);
    if (user?.token && hh > 0) return 'household';
    return 'recipe';
  });
  const [servings, setServings] = useState(() => {
    if (fromRecipeSearch && userServings) return userServings;
    const hh = Number(householdComposition);
    if (user?.token && hh > 0) return hh;
    return recipe.servings ?? 1;
  });

  // Local UI state — kept minimal
  const [voteModalVisible, setVoteModalVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [starNote, setStarNote] = useState(0);

  const commentSheet = useRef(null);
  // The comment just published, until the screen has gone to it.
  const [publishedId, setPublishedId] = useState(null);
  const nutritionSheetRef = useRef(null);
  const animatableModalRef = useRef(null);

  // Vote backdrop fade — same pattern qu'la modal search de KickoffScreen.
  // Animated.Value RN classique (useNativeDriver pour opacity), 425ms.
  const voteBackdropOpacity = useRef(new RNAnimated.Value(0)).current;
  // Guard pour éviter que le seed du vote précédent (au ouverture de la
  // modal) re-déclenche le POST via le useEffect [starNote]. Bypass le
  // prochain fire et reset.
  const skipNextVoteFetch = useRef(false);

  // Fade in backdrop quand la modal s'ouvre.
  useEffect(() => {
    if (voteModalVisible) {
      voteBackdropOpacity.setValue(0);
      RNAnimated.timing(voteBackdropOpacity, {
        toValue: 1,
        duration: 425,
        useNativeDriver: true,
      }).start();
    }
  }, [voteModalVisible, voteBackdropOpacity]);

  // Fermeture commune : fade out backdrop + slideOutUp card, puis hide.
  const closeVoteModal = useCallback(() => {
    RNAnimated.timing(voteBackdropOpacity, {
      toValue: 0,
      duration: 425,
      useNativeDriver: true,
    }).start();
    if (animatableModalRef.current) {
      animatableModalRef.current.animate('slideOutUp', 425).then(() => setVoteModalVisible(false));
    } else {
      setVoteModalVisible(false);
    }
  }, [voteBackdropOpacity]);

  const openNutritionSheet = useCallback(() => {
    nutritionSheetRef.current?.snapToIndex(0);
  }, []);

  // Derived recipe metrics
  const avgNote = useMemo(() => {
    if (!Array.isArray(recipe?.votes) || !recipe.votes.length) return 0;
    return recipe.votes.reduce((s, v) => s + (v.note ?? 0), 0) / recipe.votes.length;
  }, [recipe?.votes]);
  const nbVotes = recipe?.votes?.length ?? 0;
  const isFavorite = !!user.favorites?.some((fav) => fav._id === selectedRecipeId);

  // Scroll-driven shared value
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });
  const insets = useSafeAreaInsets();
  const { scrollView, scrollToLine } = useScrollToLine({
    scrollY,
    top: insets.top + STICKY_HEADER_HEIGHT,
    bottom: FAB_ROOM,
  });

  // Vote — fire-and-forget API → updates Redux on success
  const handleFetchVote = useCallback(
    async (note) => {
      if (!user.token || !selectedRecipeId) return;
      try {
        const response = await guardSession(
          user.token,
          fetch(`${addressIp}/recipes/vote/${selectedRecipeId}`, {
            method: 'POST',
            headers: jsonAuthHeaders(user.token),
            body: JSON.stringify({ note }),
          }),
        );
        const data = await response.json();
        if (data.result) {
          dispatch(
            updateRecipeVote({
              _id: selectedRecipeId,
              votes: data.votes,
            }),
          );
          dispatch(setRecipeVote({ recipeId: selectedRecipeId, note }));
          closeVoteModal();
        }
      } catch (err) {
        console.error('Vote failed', err);
      }
    },
    [user.token, selectedRecipeId, dispatch, closeVoteModal],
  );

  useEffect(() => {
    if (skipNextVoteFetch.current) {
      skipNextVoteFetch.current = false;
      return;
    }
    if (starNote > 0 && user.token) {
      handleFetchVote(starNote);
    }
  }, [starNote, user.token, handleFetchVote]);

  const handleVote = () => {
    if (!requireAuth('vote')) return;
    // Pre-fills the stars with the user's previous note: user.recipeVotes,
    // or votes[].user while the backend still sends it. The
    // `skipNextVoteFetch` guard keeps the seed from sending a POST through
    // the [starNote] effect.
    const previousNote = userRecipeVote(recipe, user) ?? 0;
    if (previousNote !== starNote) {
      skipNextVoteFetch.current = true;
      setStarNote(previousNote);
    }
    setVoteModalVisible(true);
  };

  // Favorite — Redux-source toggle
  const handleFavoriteToggle = useCallback(async () => {
    if (!requireAuth('favorite')) return;
    const action = isFavorite ? 'remove' : 'add';
    try {
      const response = await guardSession(
        user.token,
        fetch(`${addressIp}/users/favorites/${action}`, {
          method: 'PATCH',
          headers: jsonAuthHeaders(user.token),
          body: JSON.stringify({ recipeId: selectedRecipeId }),
        }),
      );
      const data = await response.json();
      if (data.result) {
        dispatch(toggleFavorite(recipe));
      }
    } catch (err) {
      console.error('Favorite sync failed', err);
    }
  }, [requireAuth, user.token, isFavorite, selectedRecipeId, recipe, dispatch]);

  const openComposer = () => commentSheet.current?.write({ recipeId: selectedRecipeId });

  // Published on a recipe whose comments could not be loaded, a comment would
  // stay alone under the message that says so.
  const showPublished = (comment) => {
    setPublishedId(comment._id);
    if (!areCommentsLoaded(recipe.comments)) loadDetailAgain();
  };

  // A comment answered or edited here was deleted elsewhere. Only the comments
  // are taken: the ingredients carry the marks of the user's allergies.
  const reloadComments = () =>
    fetchRecipeDetail({ token: user.token, recipeId: selectedRecipeId })
      .then((detail) => {
        if (!detail) return;
        const { comments } = detail.recipe;
        dispatch(setRecipeDetail({ _id: selectedRecipeId, comments }));
      })
      .catch((error) => console.error('RecipeScreen.reloadComments:', error?.message));

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 800);
  }, []);

  // Shopping list recalculée 100% client-side à partir de :
  //   - recipe.ingredients (populated avec ri.ingredient = Ingredient doc)
  //   - pantry (Redux state.ingredient.value — ce que l'utilisateur possède)
  //
  // Bénéfice : réagit instantanément au stepper local sans re-fetch, et
  // affiche correctement les items qui deviennent insuffisants quand le
  // nombre de portions augmente (le backend les filtre à la base, donc le
  // scaling proportionnel de missingIngredients n'aurait pas pu les
  // ressusciter).
  //
  // Nothing to buy until the ingredients are marked for the user's allergies
  // and diets: before the detail lands, or if it fails, the list would offer
  // what they exclude.
  const shoppingList = useMemo(() => {
    if (!isMarked) return [];
    if (!recipe?.ingredients?.length || !recipe?.servings) return [];
    const ratio = servings / recipe.servings;

    return withoutBlockedMembers(recipe.ingredients)
      .map((ri) => {
        const ingDoc = ri.ingredient;
        const ingId = ingDoc?._id || ingDoc;
        if (!ingId) return null;
        // NOTE : on n'exclut PAS les BASIC_INGREDIENTS (sucre/sel/farine/...)
        // de la shopping list. Le backend les ignore pour le matchRatio
        // (sinon presque tout serait flaggé manquant), mais l'utilisateur
        // peut quand même avoir besoin d'en acheter.

        const refW = ingDoc?.quantity || 1;
        const baseUnit = ingDoc?.defaultUnit || 'g';
        const requiredBase = convertToBaseUnit(ri.quantity, ri.unit, refW) * ratio;
        if (requiredBase <= 0) return null;

        // Possessed lookup par _id dans le pantry (data.* est le shape)
        const owned = pantry.find((p) => {
          const pid = p?.data?._id || p?._id;
          return pid && String(pid) === String(ingId);
        });
        const ownedQty = Number(owned?.data?.g_per_serving) || 0;
        const ownedUnit = owned?.data?.unit || owned?.data?.defaultUnit || baseUnit;
        const possessedBase = owned ? convertToBaseUnit(ownedQty, ownedUnit, refW) : 0;

        const missingBase = Math.max(0, requiredBase - possessedBase);
        if (missingBase <= 0) return null;

        const percentOwned = Math.min(100, Math.round((possessedBase / requiredBase) * 100));
        const isUnitBased = ri.unit === 'unit';

        return {
          name: ri.name,
          // Plancher à 1 : missingBase > 0 mais < 0.5 produirait "0g" avec
          // Math.round (cas typique : scaling factor petit sur petite qté).
          // isUnitBased utilise déjà Math.ceil → garanti ≥ 1.
          quantityMissing: isUnitBased
            ? Math.ceil(missingBase / refW)
            : Math.max(1, Math.round(missingBase)),
          unit: isUnitBased ? 'units' : baseUnit,
          percentOwned,
        };
      })
      .filter(Boolean);
  }, [recipe, isMarked, servings, pantry]);

  // Guard: prevent rendering with no data
  if (!recipe?.name) {
    return (
      <View style={styles.fallback}>
        {isLoadingDetail ? (
          <ActivityIndicator size="large" color={css.palette.primary800} />
        ) : (
          <Text style={styles.fallbackText}>{t('recipe.notFound')}</Text>
        )}
      </View>
    );
  }

  // Hero image source — resilient to imported recipes. Funnels through
  // the shared resolver (imageUrl http > picture local/Cloudinary > placeholder)
  // so a null/empty picture never yields a broken <Image>.
  const heroSource = resolveRecipeImageSource(recipe);

  // Video affordance — null-safe. resolveVideoUrl returns null for
  // missing/empty/non-http, so the button renders nothing in that case.
  const videoUrl = resolveVideoUrl(recipe);

  // Scaling local — basé sur `servings` (state local), pas Redux.
  // Les ingrédients sont stockés à `recipe.servings` (default auteur).
  const servingsRatio = recipe.servings && recipe.servings > 0 ? servings / recipe.servings : 1;
  const scaledIngredients = (recipe.ingredients || []).map((ing) => {
    const raw = (ing.quantity || 0) * servingsRatio;
    // Passe defaultUnit pour que `9 tsp farine` → `45g` (pas `45ml`).
    // Le defaultUnit de l'ingrédient dicte si c'est masse ou volume.
    const defaultUnit = ing.ingredient?.defaultUnit;
    const { value, unit } = formatQuantity(raw, ing.unit, defaultUnit);
    return { ...ing, displayQuantity: value, displayUnit: unit };
  });

  // Group alternative-ingredient rows that share a non-null `altGroup`.
  // Forward-compatible: when no row carries altGroup (current state of DB),
  // the output is identical to scaledIngredients.
  const groupedIngredients = groupIngredients(scaledIngredients, t('recipe.ingredients.or'));

  // Pinned iteration order (backend may not freeze object key order)
  const orderedNutrition = recipe.nutritionPerServing
    ? Object.fromEntries(
        NUTRITION_ORDER.filter((k) => recipe.nutritionPerServing[k] != null).map((k) => [
          k,
          recipe.nutritionPerServing[k],
        ]),
      )
    : null;

  const onServingsIncrement = () => setServings((s) => Math.min(s + 1, 999));
  const onServingsDecrement = () => setServings((s) => Math.max(s - 1, 1));

  // Star vote modal display
  const starsVotes = [];
  for (let i = 0; i < 5; i++) {
    starsVotes.push(
      <TouchableOpacity
        key={i}
        onPress={() => setStarNote(i + 1)}
        accessibilityRole="button"
        accessibilityLabel={`Rate ${i + 1} out of 5`}
        accessibilityState={{ selected: i < starNote }}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <FontAwesome
          name="star"
          size={36}
          color={i < starNote ? css.palette.primary500 : css.palette.neutral300}
          style={styles.voteStar}
        />
      </TouchableOpacity>,
    );
  }

  return (
    <GestureHandlerRootView testID="recipe-screen" style={styles.root}>
      <View style={styles.container}>
        <Animated.ScrollView
          ref={scrollView}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <HeroImageParallax scrollY={scrollY} source={heroSource} />

          <View style={styles.contentCard}>
            {/* Meta */}
            <Text style={styles.origin}>
              {(Array.isArray(recipe.origin) ? recipe.origin : recipe.origin ? [recipe.origin] : [])
                .map((name) => `${flagForOriginName(name)} ${localizedCountryName(name, lang)}`)
                .join(' · ')}
            </Text>
            <Text style={styles.title}>{recipe.name}</Text>
            <View style={styles.metaRow}>
              {hasDuration(recipe.preparationTime) && (
                <View style={styles.metaPill}>
                  <FontAwesome name="clock-o" size={14} color={css.palette.neutral700} />
                  <Text style={styles.metaPillText}>
                    {t('recipe.meta.minutes', { count: recipe.preparationTime })}
                  </Text>
                </View>
              )}
              {recipe.difficulty != null && (
                <View style={styles.metaPill}>
                  <FontAwesome name="signal" size={14} color={css.palette.neutral700} />
                  <Text style={styles.metaPillText}>
                    {t('recipe.meta.difficulty', { value: recipe.difficulty })}
                  </Text>
                </View>
              )}
              {orderedNutrition?.calories != null && (
                <NutritionPill
                  caloriesPerServing={orderedNutrition.calories}
                  onPress={openNutritionSheet}
                />
              )}
              {recipe.isSeasonal && <SeasonalBadge />}
            </View>

            <ActionRow
              isFavorite={isFavorite}
              onFavorite={handleFavoriteToggle}
              onVote={handleVote}
              onComment={openComposer}
              avgNote={avgNote}
              nbVotes={nbVotes}
            />

            {/* Video — renders nothing when the recipe carries no usable videoUrl */}
            {videoUrl && (
              <View style={styles.videoRow}>
                <RecipeVideoButton videoUrl={videoUrl} />
              </View>
            )}

            {/* Expiry alert — surfaces ingredients about to expire */}
            <ExpiryAlert ingredients={recipe.expiringIngredients || []} />

            {/* Description — imported recipes may have none; omit the card then */}
            {!!recipe.description && (
              <Animatable.View animation="fadeInUp" duration={500} style={styles.section}>
                <Text style={styles.sectionTitle}>{t('recipe.description.title')}</Text>
                <Text style={styles.body}>{recipe.description}</Text>
              </Animatable.View>
            )}

            {/* Ingredients — header inclut le stepper de servings :
                ajuster les portions met à jour les quantités directement
                dans la même card (feedback visuel immédiat). */}
            <Animatable.View animation="fadeInUp" duration={550} style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitleInline}>{t('recipe.ingredients.title')}</Text>
                <ServingsStepper
                  value={servings}
                  max={999}
                  onIncrement={onServingsIncrement}
                  onDecrement={onServingsDecrement}
                />
              </View>
              {seedSource === 'household' && (
                <Text style={styles.householdBadge}>
                  {t('recipe.servings.adjustedForHousehold', { count: servings })}
                </Text>
              )}
              {groupedIngredients.map((ing, i) => (
                <Text
                  key={`${ing.displayName}-${i}`}
                  style={styles.body}
                  accessibilityLabel={`${ing.displayQuantity}${ing.displayUnit} ${ing.displayName}`}
                >
                  • {ing.displayQuantity}
                  {ing.displayUnit} {ing.displayName}
                </Text>
              ))}
            </Animatable.View>

            {/* Shopping list — Amazon CTAs for missing ingredients */}
            <ShoppingList items={shoppingList} />

            {/* Steps */}
            <Animatable.View animation="fadeInUp" duration={600} style={styles.section}>
              <Text style={styles.sectionTitle}>{t('recipe.steps.title')}</Text>
              {recipe.steps?.map((text, i) => (
                <Text key={`step-${i}`} style={styles.body}>
                  {i + 1}. {text}
                </Text>
              ))}
            </Animatable.View>
          </View>

          {/* Comments — Redux source of truth, from edge to edge */}
          <CommentsSection
            key={selectedRecipeId}
            comments={recipe.comments}
            user={user}
            isLoading={isLoadingDetail}
            onRetry={loadDetailAgain}
            onPromptCompose={openComposer}
            onOpenProfile={(username) => navigateToProfile(navigation, username, user.username)}
            onVote={voteOnComment}
            onReply={(comment) =>
              commentSheet.current?.reply({ recipeId: selectedRecipeId, comment })
            }
            onOpenMenu={(comment, replyCount) =>
              commentSheet.current?.openMenu({ recipeId: selectedRecipeId, comment, replyCount })
            }
            // Loading the comments sorts them again: it finds its place after.
            revealId={isLoadingDetail ? null : publishedId}
            onReveal={(line) => {
              setPublishedId(null);
              scrollToLine(line);
            }}
          />
        </Animated.ScrollView>

        <StickyHeader
          scrollY={scrollY}
          title={recipe.name}
          onBack={() => navigation.goBack()}
          onHome={user.token ? () => enterApp(navigation) : () => exitToHome(navigation)}
        />

        <FloatingFAB onPress={openComposer} accessibilityLabel={t('recipe.actions.commentA11y')} />

        {/* VOTE STAR MODAL — backdrop animée + tap-to-dismiss */}
        <Modal
          visible={voteModalVisible}
          animationType="none"
          transparent
          statusBarTranslucent
          navigationBarTranslucent
          onRequestClose={closeVoteModal}
        >
          {/* Backdrop fade-in/out indépendant du slide de la card. */}
          <RNAnimated.View
            style={[
              StyleSheet.absoluteFill,
              styles.modalBackdrop,
              { opacity: voteBackdropOpacity },
            ]}
            pointerEvents="none"
          />
          <Pressable
            style={styles.modalCenter}
            onPress={closeVoteModal}
            accessibilityLabel={t('common.close')}
          >
            <Pressable onPress={(e) => e.stopPropagation()}>
              <Animatable.View
                ref={animatableModalRef}
                animation="slideInDown"
                duration={500}
                style={styles.voteModalContainer}
              >
                <Text style={styles.voteModalTitle}>{t('recipe.vote.title')}</Text>
                <View style={styles.starsRow}>{starsVotes}</View>
              </Animatable.View>
            </Pressable>
          </Pressable>
        </Modal>

        <NutritionSheet ref={nutritionSheetRef} nutritionPerServing={orderedNutrition} />

        <CommentSheet ref={commentSheet} onPublished={showPublished} onGone={reloadComments} />
      </View>
    </GestureHandlerRootView>
  );
}

const makeStyles = (css) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    container: {
      flex: 1,
      backgroundColor: css.palette.background,
    },
    contentCard: {
      marginTop: -css.spacing.xl,
      backgroundColor: css.palette.background,
      borderTopLeftRadius: css.radius.card,
      borderTopRightRadius: css.radius.card,
      paddingHorizontal: css.spacing.md,
      paddingTop: css.spacing.lg,
    },
    origin: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.overlineSize,
      letterSpacing: css.typography.overlineSpacing,
      // Muted ink: primary600 nearly vanished on the mint sheet (1.1:1).
      color: css.palette.neutral700,
      textTransform: 'uppercase',
    },
    title: {
      fontFamily: css.typography.fontDisplay,
      fontSize: css.typography.h1Size,
      lineHeight: css.typography.h1Line,
      color: css.palette.neutral900,
      marginTop: css.spacing.xs,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: css.spacing.sm,
      marginTop: css.spacing.md,
    },
    metaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: css.spacing.xs,
      paddingVertical: css.spacing.xs,
      paddingHorizontal: css.spacing.sm,
      borderRadius: css.radius.pill,
      // The card surface and ink of each theme: secondary200, which no theme
      // overrides, made a light pill on the dark sheet (text at 2.3:1).
      backgroundColor: css.palette.surfaceCard,
    },
    metaPillText: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.captionSize,
      color: css.palette.neutral700,
    },
    videoRow: {
      marginTop: css.spacing.md,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: css.spacing.sm,
      gap: css.spacing.sm,
    },
    sectionTitleInline: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      color: css.palette.neutral900,
    },
    householdBadge: {
      fontFamily: css.typography.fontUI,
      fontSize: css.typography.captionSize,
      fontStyle: 'italic',
      // primary700 read at 1.6 to 2.6:1 in the pastel themes.
      color: css.palette.neutral700,
      marginBottom: css.spacing.sm,
    },
    section: {
      marginTop: css.spacing.lg,
      backgroundColor: css.palette.surfaceCard,
      padding: css.spacing.md,
      borderRadius: css.radius.lg,
      ...css.shadow.sm,
    },
    sectionTitle: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      color: css.palette.neutral900,
      marginBottom: css.spacing.sm,
    },
    body: {
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySize,
      lineHeight: css.typography.bodyLine,
      color: css.palette.neutral700,
      marginBottom: css.spacing.xs,
    },
    modalCenter: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalBackdrop: {
      backgroundColor: css.palette.overlayDark,
    },
    voteModalContainer: {
      width: '85%',
      backgroundColor: css.palette.surfaceCard,
      borderRadius: css.radius.lg,
      padding: css.spacing.lg,
      alignItems: 'center',
      ...css.shadow.lg,
    },
    voteModalTitle: {
      fontFamily: css.typography.fontHeading,
      fontSize: css.typography.h3Size,
      color: css.palette.neutral900,
      marginBottom: css.spacing.md,
    },
    starsRow: {
      flexDirection: 'row',
      gap: css.spacing.xs,
    },
    voteStar: {
      marginHorizontal: css.spacing.xs,
    },
    fallback: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: css.palette.background,
    },
    fallbackText: {
      fontFamily: css.typography.fontBody,
      fontSize: css.typography.bodySize,
      color: css.palette.neutral700,
    },
  });
