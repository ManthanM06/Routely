import { render, screen } from '@testing-library/react-native';
import MapCanvas from '../src/components/MapCanvas';
import { response } from '../src/api/client';
import fixture from './fixtures/college.json';

const mockFit = jest.fn();
const mockSource = jest.fn();
jest.mock('@maplibre/maplibre-react-native', () => {
  const React = jest.requireActual('react');
  const passthrough = ({ children }: { children: React.ReactNode }) => children;
  return {
    Map: ({
      children,
      onDidFinishLoadingStyle,
    }: {
      children: React.ReactNode;
      onDidFinishLoadingStyle: () => void;
    }) => {
      React.useEffect(() => onDidFinishLoadingStyle(), [onDidFinishLoadingStyle]);
      return children;
    },
    Camera: ({ ref }: { ref: React.Ref<unknown> }) => {
      React.useImperativeHandle(ref, () => ({ fitBounds: mockFit }));
      return null;
    },
    GeoJSONSource: ({ id, data }: { id: string; data: unknown }) => {
      mockSource(id, data);
      return null;
    },
    Layer: () => null,
    Marker: passthrough,
  };
});

test('map projects station IDs and fits the selected route, including the interchange', async () => {
  const routes = response.parse(fixture).itineraries;
  const props = {
    top: 200,
    bottom: 130,
    origin: { lat: 19.22, lng: 73.08 },
    destination: { lat: 19.12, lng: 72.99 },
    stations: {
      DI: { name: 'Dombivli', coordinates: { lat: 19.218, lng: 73.086 } },
      TNA: { name: 'Thane', coordinates: { lat: 19.185, lng: 72.975 } },
      GNSL: { name: 'Ghansoli', coordinates: { lat: 19.116, lng: 73.007 } },
    },
  };
  await render(<MapCanvas {...props} itinerary={routes[1]} />);
  expect(screen.getByText('A')).toBeTruthy();
  expect(screen.getByText('B')).toBeTruthy();
  expect(mockSource).toHaveBeenCalledWith('leg1', {
    type: 'LineString',
    coordinates: [
      [73.086, 19.218],
      [72.975, 19.185],
    ],
  });
  expect(mockSource).toHaveBeenCalledWith('changes', {
    type: 'MultiPoint',
    coordinates: [[72.975, 19.185]],
  });
  expect(mockFit).toHaveBeenCalledWith(
    expect.any(Array),
    expect.objectContaining({ padding: { top: 200, bottom: 130, left: 32, right: 32 } }),
  );
  mockFit.mockClear();
  await screen.rerender(<MapCanvas {...props} itinerary={routes[0]} />);
  expect(mockFit).toHaveBeenCalledTimes(1);
  expect(mockSource).toHaveBeenCalledWith('leg0', routes[0].legs[0].geometry);
});
