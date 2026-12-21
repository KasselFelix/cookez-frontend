import { Text, TouchableOpacity } from 'react-native';
import { useDispatch } from 'react-redux';
import buttonStyles from '../styles/Button';

/**
 * @param {{
 *   dataFlow: () => void,
 *   text: React.ReactNode,
 *   buttonType: object,
 *   accessibilityLabel?: string,
 *   hitSlop?: number | object,
 * }} props - `accessibilityLabel` names an icon-only button; `hitSlop` brings
 *   a small one to the 48 dp touch target.
 */
export default function MySmallButton({ dataFlow, text, buttonType, accessibilityLabel, hitSlop }) {
  const dispatch = useDispatch();

  const handlePress = () => {
    dataFlow();
  };

  return (
    <TouchableOpacity
      style={buttonType}
      activeOpacity={0.8}
      onPress={() => handlePress()}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={hitSlop}
    >
      <Text style={buttonStyles.buttonText}>{text}</Text>
    </TouchableOpacity>
  );
}
