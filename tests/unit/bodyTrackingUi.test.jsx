// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import 'fake-indexeddb/auto';
import BodyTab from '../../src/components/BodyTab.jsx';
import { closeDB, initDB } from '../../src/database/db.js';

const DATABASE_NAME = 'actions-tracker';

function deleteDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE_NAME);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion was blocked.'));
  });
}

describe('Body tracker UI', () => {
  beforeEach(async () => {
    closeDB();
    await deleteDatabase();
    await initDB();
  });

  afterEach(async () => {
    cleanup();
    closeDB();
    await deleteDatabase();
  });

  it('supports manual food logging and repeats recent entries with updated daily totals', async () => {
    const user = userEvent.setup();
    render(<BodyTab onClose={() => {}} />);
    await waitFor(() => expect(screen.queryByText('Loading your Body tracker…')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Log food' }));
    await user.type(screen.getByLabelText('Food name'), 'Oats');
    await user.type(screen.getByLabelText('Serving size (optional)'), '1 cup');
    await user.type(screen.getByLabelText('Calories (kcal)'), '300');
    await user.type(screen.getByLabelText('Protein (g)'), '20');
    await user.type(screen.getByLabelText('Carbohydrates (g)'), '45');
    await user.type(screen.getByLabelText('Fat (g)'), '8');
    await user.click(screen.getByRole('button', { name: 'Save food' }));

    expect(await screen.findByText(/300 kcal · P 20 g · C 45 g · F 8 g/)).toBeTruthy();
    expect(screen.getByText('Food entry saved.').textContent).toBe('Food entry saved.');

    await user.click(screen.getByRole('button', { name: 'Add Oats · 1 cup again' }));
    await waitFor(() => expect(screen.getAllByText('Oats')).toHaveLength(2));
    expect(screen.getByText('Calories').parentElement.textContent).toContain('600');
  });

  it('keeps form errors visible when invalid workout values are submitted', async () => {
    const user = userEvent.setup();
    render(<BodyTab onClose={() => {}} />);
    await waitFor(() => expect(screen.queryByText('Loading your Body tracker…')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Log workout' }));
    await user.type(screen.getByLabelText('Exercise name'), 'Squat');
    await user.type(screen.getByLabelText('Sets'), '0');
    await user.type(screen.getByLabelText('Reps'), '8');
    fireEvent.submit(screen.getByRole('button', { name: 'Save workout' }).closest('form'));

    expect((await screen.findByRole('alert')).textContent).toContain('Sets and reps must be at least 1.');
    expect(screen.getByLabelText('Exercise name').value).toBe('Squat');
  });
});
