import { render, screen, fireEvent } from '@testing-library/react-native';
import { Button } from '../src/components/Controls';
import { target } from '../src/theme/tokens';
test('native controls render a labelled touch target', async () => {
  const press = jest.fn();
  await render(<Button active label="Explore" onPress={press} />);
  const button = screen.getByRole('button', { name: 'Explore' });
  expect(button).toHaveStyle({ minHeight: target });
  await fireEvent.press(button);
  expect(press).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/undefined/)).toBeNull();
});
