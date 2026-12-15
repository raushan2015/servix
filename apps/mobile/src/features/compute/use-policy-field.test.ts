// Author: RAUSHAN KUMAR CHAUDHARY
import { act, renderHook } from '@testing-library/react-native';
import { usePolicyField } from './use-policy-field';

it('preserves unsaved changes through polling and isolates server revisions', async () => {
  const { result, rerender } = await renderHook(
    ({ key, cpu }: { key: string; cpu: number }) => usePolicyField(key, cpu),
    { initialProps: { key: 'local-1', cpu: 500 } },
  );
  await act(async () => result.current[1](300));
  await rerender({ key: 'local-1', cpu: 500 });
  expect(result.current[0]).toBe(300);
  await rerender({ key: 'peer-1', cpu: 750 });
  expect(result.current[0]).toBe(750);
  await act(async () => result.current[1](600));
  await rerender({ key: 'peer-2', cpu: 650 });
  expect(result.current[0]).toBe(650);
});
