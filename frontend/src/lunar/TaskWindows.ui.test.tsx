// @vitest-environment happy-dom
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {TaskWindows} from './TaskWindows';

afterEach(cleanup);

it('finds contiguous windows, enforces contact when requested, and inspects exact sampled UTC', () => {
  const start = Date.parse('2026-11-14T00:00:00Z');
  const inspect = vi.fn();
  render(<TaskWindows joint={[true, true, false, true, true, true]}
    contact={[true, false, true, false, true, true]} contactRequired={false}
    start={start} stepMinutes={30} onInspect={inspect}/>);
  expect(screen.getByRole('status').textContent).toBe('2 eligible windows.');
  fireEvent.click(screen.getByLabelText(/Require modeled Earth contact/));
  expect(screen.getByRole('status').textContent).toBe('1 eligible window.');
  expect(screen.getByText('2026-11-14 03:00').getAttribute('datetime')).toBe('2026-11-14T03:00:00.000Z');
  fireEvent.click(screen.getByRole('button', {name:'Inspect window start'}));
  expect(inspect).toHaveBeenCalledWith(start + 120 * 60_000);
  fireEvent.change(screen.getByLabelText(/Task duration/), {target: {value:'60.01'}});
  expect(screen.getByRole('status').textContent).toBe('No sampled window fits this task.');
  fireEvent.change(screen.getByLabelText(/Task duration/), {target: {value:''}});
  expect(screen.getByRole('status').textContent).toBe('Enter a task duration of at least one minute.');
});
