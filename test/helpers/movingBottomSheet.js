// Bottom sheets that open and close, and hide their content once closed. The
// official mock always shows it, and its snapToIndex(), present() and close()
// do nothing.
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

// Keeps the modal sheets on their way, until the function it returns is called.
let arrival = null;
function holdMoves() {
  let arrive;
  arrival = new Promise((resolve) => {
    arrive = resolve;
  });
  return () => {
    arrival = null;
    arrive();
  };
}

// Closed until present(). The library moves it from the UI thread: it tells
// onAnimate after the call, and only of an index it is not already on, then
// arrives, and tells onDismiss once closed. Opened again while it closes, it
// stays there and tells nothing.
class MovingBottomSheetModal extends React.Component {
  constructor(props) {
    super(props);
    this.state = { index: -1 };
  }

  async snapToIndex(index) {
    this.target = index;
    await null;
    if (index === this.state.index) return;
    this.props.onAnimate?.(this.state.index, index);
    await arrival;
    if (index !== this.target) return;
    this.props.animatedIndex?.set(index);
    this.setState({ index });
    if (index < 0) this.props.onDismiss?.();
  }

  present() {
    this.snapToIndex(0);
  }

  close() {
    this.snapToIndex(-1);
  }

  render() {
    return this.state.index < 0 ? null : this.props.children;
  }
}

module.exports = {
  __esModule: true,
  ...officialMock,
  default: MovingBottomSheet,
  BottomSheetModal: MovingBottomSheetModal,
  holdMoves,
};
