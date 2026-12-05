import React, { useRef, useState } from 'react';
import { attributeLabel } from '../../constants.js';
import { GROWTH_ATTRIBUTES, HABIT_TEMPLATES } from '../../data/habitTemplates.js';
import { createHabitRecord } from '../../database/habitRepository.js';
import { commitOnboardingPlan } from '../../database/commit.js';
import { getSelfModel } from '../../database/selfModelRepository.js';
import { Button } from '../ui/Buttons.jsx';
import './OnboardingFlow.css';

export default function OnboardingFlow({ onComplete }) {
  const [step, setStep] = useState(0);
  const [attributes, setAttributes] = useState(['body']);
  const [areaIndex, setAreaIndex] = useState(0);
  const [selected, setSelected] = useState([]);
  const [customHabits, setCustomHabits] = useState([]);
  const [custom, setCustom] = useState('');
  const [timeSlot, setTimeSlot] = useState('morning');
  const [reminderTime, setReminderTime] = useState('08:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const committed = useRef(false);

  const area = attributes[areaIndex];
  const choices = [
    ...HABIT_TEMPLATES.filter(template => attributes.includes(template.domain) && selected.includes(template.id)),
    ...customHabits.filter(habit => attributes.includes(habit.domain)),
  ];
  const areaChoices = choices.filter(choice => choice.domain === area);
  const areaTemplates = HABIT_TEMPLATES.filter(template => template.domain === area && !selected.includes(template.id));

  const toggleAttribute = key => setAttributes(current =>
    current.includes(key) ? current.filter(item => item !== key) : [...current, key]
  );

  function addCustom() {
    const name = custom.trim();
    if (!name) return false;
    setCustomHabits(current => [...current, { name, domain: area, tiny: '' }]);
    setCustom('');
    return true;
  }

  function nextArea() {
    const hasPendingCustom = addCustom();
    if (areaIndex < attributes.length - 1) {
      setError('');
      setAreaIndex(areaIndex + 1);
    } else if (choices.length || hasPendingCustom) {
      setError('');
      setStep(3);
    } else {
      setError('Add at least one habit to get started. You can skip the other areas.');
    }
  }

  function previousArea() {
    addCustom();
    setError('');
    if (areaIndex > 0) setAreaIndex(areaIndex - 1);
    else setStep(1);
  }

  async function finish() {
    setSaving(true);
    setError('');
    try {
      if (!choices.length) {
        setError('Choose or add at least one habit.');
        setSaving(false);
        return;
      }
      if (!committed.current) {
        const selfModel = await getSelfModel();
        const habits = choices.map(choice => createHabitRecord({
          name: choice.name,
          domain: choice.domain,
          frequency: { type: 'daily' },
          tinyVersion: choice.tiny,
          implementationIntention: { anchor: '', behavior: '', location: '', timeSlot },
        }));
        await commitOnboardingPlan({
          habits,
          selfModel: { ...selfModel, onboardingCompletedAt: new Date().toISOString(), onboardingVersion: 2 },
          settings: {
            reminders: JSON.stringify([{ id: 4, label: 'DAILY REMINDER', time: reminderTime, enabled: false }]),
            firstHabitReminderPrompt: 'pending',
          },
        });
        committed.current = true;
      }
      await onComplete({ startInToday: true });
    } catch (err) {
      console.error('[Onboarding] Could not save setup:', err);
      setError(committed.current ? 'Your plan was saved, but Today could not open. Try again.' : 'Could not save your plan. Please try again.');
      setSaving(false);
    }
  }

  return (
    <main aria-label="First-run onboarding" className="onboarding">
      <div className="onboarding-content">
        {step === 0 && (
          <div className="onboarding-intro">
            <p className="onboarding-eyebrow">A little progress, every day</p>
            <h1>Become who you want to be.</h1>
            <p>Turn intentions into visible evidence of growth.</p>
            <p>Your first week is about learning your normal. Start small, at your own pace.</p>
            <Button variant="primary" onClick={() => setStep(1)}>Get started</Button>
          </div>
        )}
        {step === 1 && (
          <>
            <p className="onboarding-eyebrow">Your starting point</p>
            <h1>What do you want to grow?</h1>
            <p>Choose the areas that matter to you. You can change your plan later.</p>
            <div className="onboarding-areas">
              {GROWTH_ATTRIBUTES.map(attribute => (
                <label key={attribute.key} className="onboarding-area">
                  <input type="checkbox" checked={attributes.includes(attribute.key)} onChange={() => toggleAttribute(attribute.key)} />
                  <span><strong>{attributeLabel(attribute.key)}</strong><small>{attribute.description}</small></span>
                </label>
              ))}
            </div>
            <div className="onboarding-actions">
              <Button variant="secondary" onClick={() => setAttributes(GROWTH_ATTRIBUTES.map(attribute => attribute.key))}>I want all five</Button>
              <Button variant="primary" disabled={!attributes.length} onClick={() => { setAreaIndex(0); setError(''); setStep(2); }}>Continue</Button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <p className="onboarding-eyebrow">Area {areaIndex + 1} of {attributes.length}</p>
            <h1>What would you like to do for {attributeLabel(area)}?</h1>
            <p>Pick a few small habits, write your own, or skip this area for now.</p>
            <label className="onboarding-field">
              Ideas to get started
              <select value="" onChange={event => {
                if (event.target.value) {
                  setSelected(current => [...current, event.target.value]);
                  setError('');
                }
              }}>
                <option value="">Choose an idea</option>
                {areaTemplates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
              </select>
            </label>
            <label className="onboarding-field">
              Add your own habit (optional)
              <input value={custom} onChange={event => setCustom(event.target.value)} maxLength={120} placeholder="What feels right for you?" />
            </label>
            {custom.trim() && <Button variant="secondary" onClick={() => { addCustom(); setError(''); }}>Add habit</Button>}
            {areaChoices.length > 0 && (
              <div className="onboarding-choices" aria-label={`${attributeLabel(area)} habits`}>
                {areaChoices.map(choice => (
                  <div className="onboarding-choice" key={choice.id || `${choice.domain}-${customHabits.indexOf(choice)}`}>
                    <span><strong>{choice.name}</strong>{choice.tiny && <small>On a busy day: {choice.tiny}</small>}</span>
                    <button type="button" aria-label={`Remove ${choice.name}`} onClick={() => {
                      if (choice.id) setSelected(current => current.filter(id => id !== choice.id));
                      else setCustomHabits(current => current.filter(habit => habit !== choice));
                    }}>Remove</button>
                  </div>
                ))}
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="onboarding-actions">
              <Button variant="secondary" onClick={previousArea}>Back</Button>
              <Button variant="primary" onClick={nextArea}>{areaChoices.length || custom.trim() ? 'Continue' : 'Skip area'}</Button>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <p className="onboarding-eyebrow">Make it yours</p>
            <h1>When works for you?</h1>
            <p>Pick a time that fits your day. You can always adjust it later.</p>
            <label className="onboarding-field">
              Time of day
              <select value={timeSlot} onChange={event => setTimeSlot(event.target.value)}>
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
              </select>
            </label>
            <label className="onboarding-field">
              Reminder time
              <input type="time" required value={reminderTime} onChange={event => setReminderTime(event.target.value)} />
            </label>
            <p>We'll ask before enabling reminders after your first check-off.</p>
            {error && <p role="alert">{error}</p>}
            <div className="onboarding-actions">
              <Button variant="secondary" disabled={saving || committed.current} onClick={() => setStep(2)}>Back</Button>
              <Button variant="primary" disabled={saving || !reminderTime} onClick={finish}>{saving ? 'Saving...' : 'Go to Today'}</Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
