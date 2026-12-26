// A bottom sheet that opens and closes, and hides its content once closed. The
// official mock always shows it, and its snapToIndex() and close() do nothing.
//
//   jest.mock('@gorhom/bottom-sheet', () => require('../helpers/movingBottomSheet'));
const React = require('react');
const officialMock = require('@gorhom/bottom-sheet/mock');

class MovingBottomSheet extends React.Component {
  constructor(props) {
    super(props);
    this.state = { index: props.index ?? 0 };
  }

  snapToIndex(index) {
    this.props.animatedIndex?.set(index);
    this.setState({ index });
  }

  close() {
    this.snapToIndex(-1);
  }

  render() {
    return this.state.index < 0 ? null : this.props.children;
  }
}

module.exports = { __esModule: true, ...officialMock, default: MovingBottomSheet };
