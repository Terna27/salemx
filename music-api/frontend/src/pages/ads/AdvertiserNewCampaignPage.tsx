import { AudioArtworkField, uploadArtwork } from './AudioArtworkField';
import { phase } from '../../lib/campaignSchedule';
import { useEffect, useState } from 'react';
import { NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  createAdvertiserCampaign,
  getAdvertiserCampaign,
  getAdvertisingPlans,
  getAdvertisingPlacements,
  uploadCreativeMedia,
} from '../../lib/adsApi';
import type { AdPlacement, AdvertisingPlan, CampaignObjective } from '../../types/ads';
import './AdvertiserPortal.css';

function formatMoney(amountMinor: number, currency = 'NGN'): string {
  const amountMajor = amountMinor / 100;
  if (currency.toUpperCase() === 'NGN') {
    return `₦${amountMajor.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${currency.toUpperCase()} ${amountMajor.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const OBJECTIVES: { value: CampaignObjective; label: string; description: string }[] = [
  {
    value: 'brand_awareness',
    label: 'Brand Awareness',
    description: 'Maximize visibility and recall among Salemx listeners and video reel viewers.',
  },
  {
    value: 'traffic',
    label: 'Website & App Traffic',
    description: 'Send users to your external website, landing page, or online shop.',
  },
  {
    value: 'conversions',
    label: 'Sales & Conversions',
    description: 'Drive high-intent actions, sign-ups, ticket bookings, or purchases.',
  },
  {
    value: 'engagement',
    label: 'Music & Reels Engagement',
    description: 'Promote audio tracks, releases, or reels content to engage Salemx listeners and viewers.',
  },
  {
    value: 'app_promotion',
    label: 'App & Release Promotion',
    description: 'Drive downloads, app installations, and broad discovery across Salemx platforms.',
  },
];

export default function AdvertiserNewCampaignPage() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const renewal = searchParams.get('renew');
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const preselectedPlanId = searchParams.get('plan_id');

  // Wizard step (1 to 4)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Available metadata
  const [plans, setPlans] = useState<AdvertisingPlan[]>([]);
  const [placements, setPlacements] = useState<AdPlacement[]>([]);
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);

  // Step 1: Basics
  const [campaignName, setCampaignName] = useState('');
  const [objective, setObjective] = useState<string>('brand_awareness');

  // Step 2: Plan & Budget
  const [selectedPlanId, setSelectedPlanId] = useState<number | undefined>(
    preselectedPlanId ? parseInt(preselectedPlanId, 10) : undefined,
  );
  const [budgetMajor, setBudgetMajor] = useState<string>('25000');
  const [currency, setCurrency] = useState('NGN');

  // Step 3: Placements & Schedule
  const [selectedPlacementIds, setSelectedPlacementIds] = useState<number[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Step 4: Creative Upload (Optional during creation)
  const [artwork, setArtwork] = useState<File | null>(null);
  const [creativeFile, setCreativeFile] = useState<File | null>(null);
  const [creativeName, setCreativeName] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');

  // Submitting state & errors
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setIsLoadingMeta(true);
    Promise.all([getAdvertisingPlans(), getAdvertisingPlacements(),
      renewal && token && /^[1-9][0-9]*$/.test(renewal)
        ? getAdvertiserCampaign(renewal, token) : null])
      .then(([plansData, placementsData, source]) => {
        if (!mounted) return;
        setPlans(plansData || []);
        setPlacements(placementsData || []);

        if (renewal) {
          if (!source || String(source.id) !== renewal ||
              !['expired','completed'].includes(phase(source, Date.now()))) {
            throw new Error('Only your own expired or completed campaigns can be renewed.');
          }
          setCampaignName(source.name);
          setObjective(source.objective);
          setSelectedPlanId(undefined);
          setBudgetMajor('');
          setSelectedPlacementIds(placementsData.filter(p => p.is_active &&
            source.placements.some(old => old.id === p.id)).map(p => p.id));
          setLoadedSource(renewal);
          return;
        }

        // Default placements: select active placements by default
        const activePlacementIds = (placementsData || [])
          .filter((p) => p.is_active)
          .map((p) => p.id);
        setSelectedPlacementIds(activePlacementIds);

        // Check if preselected plan exists and is active
        if (preselectedPlanId) {
          const matchedPlan = (plansData || []).find(
            (p) => p.id === parseInt(preselectedPlanId, 10),
          );
          if (matchedPlan && matchedPlan.is_active) {
            setSelectedPlanId(matchedPlan.id);
            setBudgetMajor((matchedPlan.price_amount / 100).toString());
            setCurrency(matchedPlan.currency);
          } else if (matchedPlan && !matchedPlan.is_active) {
            setSelectedPlanId(undefined);
            setFormError(`The requested package '${matchedPlan.name}' is currently in review and unavailable for purchase.`);
          }
        }
      })
      .catch((err) => {
        if (mounted) {
          setFormError(err instanceof Error ? err.message : 'Failed to load plans or placements');
        }
      })
      .finally(() => {
        if (mounted) setIsLoadingMeta(false);
      });

    return () => {
      mounted = false;
    };
  }, [preselectedPlanId, renewal, token]);

  const handlePlanSelection = (planId: number | undefined) => {
    setSelectedPlanId(planId);
    if (planId) {
      const plan = plans.find((p) => p.id === planId);
      if (plan) {
        setBudgetMajor((plan.price_amount / 100).toString());
        setCurrency(plan.currency);
      }
    }
  };

  const togglePlacement = (placementId: number) => {
    setSelectedPlacementIds((prev) =>
      prev.includes(placementId)
        ? prev.filter((id) => id !== placementId)
        : [...prev, placementId],
    );
  };

  // Validation per step
  const validateStep = (step: number): boolean => {
    setFormError(null);
    if (step === 1) {
      if (!campaignName.trim()) {
        setFormError('Please enter a campaign name.');
        return false;
      }
      return true;
    }

    if (step === 2) {
      const budgetNum = parseFloat(budgetMajor);
      if (isNaN(budgetNum) || budgetNum <= 0) {
        setFormError('Please enter a valid positive budget amount.');
        return false;
      }
      return true;
    }

    if (step === 3) {
      if (selectedPlacementIds.length === 0) {
        setFormError('Please select at least one active advertising placement.');
        return false;
      }
      if (renewal && (!startDate || !endDate)) {
        setFormError('Choose new start and end dates for this renewal.');
        return false;
      }
      if (endDate && Date.parse(endDate) <= Date.now()) {
        setFormError('Choose a future end date. Delivery ends at midnight UTC on that date.');
        return false;
      }
      if (startDate && endDate && new Date(startDate) >= new Date(endDate)) {
        setFormError('End date must be after the start date.');
        return false;
      }
      return true;
    }

    if (step === 4) {
      if (creativeFile) {
        if (!destinationUrl.trim()) {
          setFormError('Destination URL is required when uploading a creative asset.');
          return false;
        }
        if (!/^https?:\/\//i.test(destinationUrl.trim())) {
          setFormError('Destination URL must start with http:// or https://');
          return false;
        }
      }
      return true;
    }

    return true;
  };

  const handleNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 4));
    }
  };

  const handlePrevStep = () => {
    setFormError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleCreateCampaign = async () => {
    if (!validateStep(1) || !validateStep(2) || !validateStep(3) || !validateStep(4)) {
      return;
    }

    if (!token) {
      setFormError('You must be signed in to create a campaign.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      const budgetMinor = Math.round(parseFloat(budgetMajor) * 100);

      const campaignResult = await createAdvertiserCampaign(
        {
          name: campaignName.trim(),
          objective,
          plan_id: selectedPlanId,
          budget_amount: budgetMinor,
          currency: currency.toUpperCase(),
          start_date: startDate ? new Date(startDate).toISOString() : undefined,
          end_date: endDate ? new Date(endDate).toISOString() : undefined,
          placement_ids: selectedPlacementIds,
        },
        token,
      );

      const createdCampaignId = campaignResult.campaign?.id || campaignResult.id;

      // If user provided a creative file, upload it immediately
      if (creativeFile) {
        try { const saved = await uploadCreativeMedia(
          createdCampaignId,
          creativeFile,
          creativeName.trim() || creativeFile.name,
          destinationUrl.trim(),
          token,
        );
        if (artwork && saved.media_type === 'audio') {
          try {
            await uploadArtwork(createdCampaignId, saved.id, artwork, saved.destination_url, token);
          } catch {
            window.alert('MP3 saved. Banner upload failed. Use Add or replace banner on the audio card.');
          }
        }
        } catch (error) {
          const reason = error instanceof Error ? error.message : 'Upload failed';
          window.alert(`Draft saved. ${reason}\nRetry the upload on the campaign page.`);
        }
      }

      // Navigate to campaign detail page
      navigate(`/advertiser/campaigns/${createdCampaignId}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create campaign');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="advertiser-container">
      {/* Title */}
      <div className="advertiser-page-title-row">
        <div>
          <h1 className="advertiser-page-heading">{renewal ? 'Renew as a new campaign' : 'Create New Campaign'}</h1>
          {renewal && <p>Review the copied name, objective and active placements. Choose a new budget,
            schedule and creative. The original campaign, payments and analytics stay unchanged.</p>}
          <div className="advertiser-page-subheading">
            Configure your objective, budget, target placements, and creative assets.
          </div>
        </div>

        <NavLink to="/advertiser/campaigns" className="ad-btn ad-btn-outline ad-btn-sm">
          Cancel
        </NavLink>
      </div>

      {user?.platform_role === 'SUPER_ADMIN' && <div className="ad-card" style={{padding:16,marginBottom:20}}>Your own campaigns are payment-exempt as super admin. No Paystack payment is required. Package budgets are reference values; creative approval and delivery rules still apply.</div>}
      {/* Stepper Wizard Indicator */}
      <div className="ad-stepper" style={{ maxWidth: 720, margin: '0 auto 36px' }}>
        <div className={`ad-stepper-item ${currentStep === 1 ? 'active' : currentStep > 1 ? 'completed' : ''}`}>
          <div className="ad-stepper-circle">
            {currentStep > 1 ? '✓' : '1'}
          </div>
          <span className="ad-stepper-label">Objective</span>
        </div>

        <div className={`ad-stepper-item ${currentStep === 2 ? 'active' : currentStep > 2 ? 'completed' : ''}`}>
          <div className="ad-stepper-circle">
            {currentStep > 2 ? '✓' : '2'}
          </div>
          <span className="ad-stepper-label">Budget & Plan</span>
        </div>

        <div className={`ad-stepper-item ${currentStep === 3 ? 'active' : currentStep > 3 ? 'completed' : ''}`}>
          <div className="ad-stepper-circle">
            {currentStep > 3 ? '✓' : '3'}
          </div>
          <span className="ad-stepper-label">Placements</span>
        </div>

        <div className={`ad-stepper-item ${currentStep === 4 ? 'active' : ''}`}>
          <div className="ad-stepper-circle">4</div>
          <span className="ad-stepper-label">Creative & Review</span>
        </div>
      </div>

      {formError && (
        <div className="ad-notice ad-notice-warn" style={{ maxWidth: 760, margin: '0 auto 24px' }}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>{formError}</div>
        </div>
      )}

      {renewal && !isLoadingMeta && loadedSource !== renewal ? null : isLoadingMeta ? (
        <div style={{ textAlign: 'center', padding: '60px 20px' }}>
          <div style={{ display: 'inline-block', width: 32, height: 32, border: '3px solid rgba(255, 94, 58, 0.2)', borderTopColor: '#FF5E3A', borderRadius: '50%', animation: 'adSpin 0.8s linear infinite' }} />
          <p style={{ marginTop: 12, color: 'var(--ad-text-muted)' }}>Loading campaign setup options...</p>
        </div>
      ) : (
        <>
          {/* STEP 1: Objective & Name */}
          {currentStep === 1 && (
        <div className="ad-form-card" style={{ maxWidth: 760, margin: '0 auto' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 6px', color: 'var(--ad-text-main)' }}>
            Step 1: Campaign Name & Primary Objective
          </h2>
          <p style={{ color: 'var(--ad-text-muted)', fontSize: '0.88rem', margin: '0 0 24px' }}>
            Choose what you want to achieve with this campaign.
          </p>

          <div className="ad-form-group">
            <label className="ad-form-label">
              Campaign Name <span className="required">*</span>
            </label>
            <input
              type="text"
              className="ad-form-input"
              placeholder="e.g. Summer Single Release 2026, Black Friday Sale"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              required
            />
            <div className="ad-form-hint">A descriptive name to organize your campaigns.</div>
          </div>

          <div className="ad-form-group">
            <label className="ad-form-label">Campaign Objective</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
              {OBJECTIVES.map((obj) => (
                <div
                  key={obj.value}
                  onClick={() => setObjective(obj.value)}
                  style={{
                    padding: 16,
                    borderRadius: 'var(--ad-radius-md)',
                    border: `2px solid ${objective === obj.value ? 'var(--ad-primary)' : 'var(--ad-border)'}`,
                    background: objective === obj.value ? 'rgba(255, 94, 58, 0.04)' : 'var(--ad-bg-subtle)',
                    cursor: 'pointer',
                    transition: 'var(--ad-transition)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <strong style={{ fontSize: '0.95rem', color: 'var(--ad-text-main)' }}>{obj.label}</strong>
                    <input
                      type="radio"
                      name="objective"
                      checked={objective === obj.value}
                      onChange={() => setObjective(obj.value)}
                    />
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ad-text-muted)', lineHeight: 1.4 }}>
                    {obj.description}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 32 }}>
            <button type="button" className="ad-btn ad-btn-primary" onClick={handleNextStep}>
              Next: Budget & Plan →
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Plan & Budget */}
      {currentStep === 2 && (
        <div className="ad-form-card" style={{ maxWidth: 760, margin: '0 auto' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 6px', color: 'var(--ad-text-main)' }}>
            Step 2: Select Advertising Plan & Budget
          </h2>
          <p style={{ color: 'var(--ad-text-muted)', fontSize: '0.88rem', margin: '0 0 24px' }}>
            Choose an official plan package or specify a custom budget for this campaign.
          </p>

          <div className="ad-form-group">
            <label className="ad-form-label">Preset Package (Optional)</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
              <div
                onClick={() => handlePlanSelection(undefined)}
                style={{
                  padding: 16,
                  borderRadius: 'var(--ad-radius-md)',
                  border: `2px solid ${selectedPlanId === undefined ? 'var(--ad-primary)' : 'var(--ad-border)'}`,
                  background: selectedPlanId === undefined ? 'rgba(255, 94, 58, 0.04)' : 'var(--ad-bg-subtle)',
                  cursor: 'pointer',
                }}
              >
                <strong>Custom Campaign</strong>
                <div style={{ fontSize: '0.8rem', color: 'var(--ad-text-muted)', marginTop: 4 }}>
                  Set your own custom budget and flight dates.
                </div>
              </div>

              {plans.map((p) => {
                const isSelected = selectedPlanId === p.id;
                const isInactive = !p.is_active;

                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      if (!isInactive) handlePlanSelection(p.id);
                    }}
                    style={{
                      padding: 16,
                      borderRadius: 'var(--ad-radius-md)',
                      border: `2px solid ${isSelected ? 'var(--ad-primary)' : 'var(--ad-border)'}`,
                      background: isSelected ? 'rgba(255, 94, 58, 0.04)' : 'var(--ad-bg-subtle)',
                      cursor: isInactive ? 'not-allowed' : 'pointer',
                      opacity: isInactive ? 0.6 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{p.name}</strong>
                      {isInactive && (
                        <span className="ad-badge ad-badge-draft" style={{ fontSize: '0.65rem' }}>
                          In Review
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--ad-primary)', marginTop: 4 }}>
                      {formatMoney(p.price_amount, p.currency)}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ad-text-muted)', marginTop: 2 }}>
                      {p.duration_days} Days Flight
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ad-form-grid-2">
            <div className="ad-form-group">
              <label className="ad-form-label">
                Budget Amount ({currency}) <span className="required">*</span>
              </label>
              <input
                type="number"
                min="1"
                step="any"
                className="ad-form-input"
                placeholder="25000"
                value={budgetMajor}
                onChange={(e) => setBudgetMajor(e.target.value)}
                required
              />
              <div className="ad-form-hint">
                Minor currency conversion: {formatMoney(Math.round(parseFloat(budgetMajor || '0') * 100), currency)}
              </div>
            </div>

            <div className="ad-form-group">
              <label className="ad-form-label">Currency</label>
              <select
                className="ad-form-select"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="NGN">NGN (Nigerian Naira - ₦)</option>
                <option value="USD">USD (US Dollar - $)</option>
                <option value="EUR">EUR (Euro - €)</option>
                <option value="GBP">GBP (British Pound - £)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 32 }}>
            <button type="button" className="ad-btn ad-btn-secondary" onClick={handlePrevStep}>
              ← Back
            </button>
            <button type="button" className="ad-btn ad-btn-primary" onClick={handleNextStep}>
              Next: Placements & Schedule →
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Placements & Schedule */}
      {currentStep === 3 && (
        <div className="ad-form-card" style={{ maxWidth: 760, margin: '0 auto' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 6px', color: 'var(--ad-text-main)' }}>
            Step 3: Target Placements & Campaign Schedule
          </h2>
          <p style={{ color: 'var(--ad-text-muted)', fontSize: '0.88rem', margin: '0 0 24px' }}>
            Select which Salemx surfaces will deliver your advertisement.
          </p>

          <div className="ad-form-group">
            <label className="ad-form-label">
              Advertising Placements <span className="required">*</span>
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {placements.map((plc) => {
                const isSelected = selectedPlacementIds.includes(plc.id);
                const isInactive = !plc.is_active;

                return (
                  <div
                    key={plc.id}
                    onClick={() => {
                      if (!isInactive) togglePlacement(plc.id);
                    }}
                    style={{
                      padding: 16,
                      borderRadius: 'var(--ad-radius-md)',
                      border: `2px solid ${isSelected ? 'var(--ad-primary)' : 'var(--ad-border)'}`,
                      background: isSelected ? 'rgba(255, 94, 58, 0.04)' : 'var(--ad-bg-subtle)',
                      cursor: isInactive ? 'not-allowed' : 'pointer',
                      opacity: isInactive ? 0.6 : 1,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 14,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={isInactive}
                      onChange={() => {
                        if (!isInactive) togglePlacement(plc.id);
                      }}
                      style={{ marginTop: 4 }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: '0.95rem', color: 'var(--ad-text-main)' }}>{plc.name}</strong>
                        {isInactive ? (
                          <span className="ad-badge ad-badge-draft" style={{ fontSize: '0.68rem' }}>
                            Inactive / Soon
                          </span>
                        ) : (
                          <span className="ad-badge ad-badge-active" style={{ fontSize: '0.68rem' }}>
                            Active Inventory
                          </span>
                        )}
                      </div>
                      <p style={{ color: 'var(--ad-text-muted)', fontSize: '0.82rem', margin: '4px 0 6px' }}>
                        {plc.description}
                      </p>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ad-text-dim)' }}>
                        Supported formats: <strong>{plc.supported_formats.join(', ')}</strong> · Location: <strong>{plc.location}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ad-form-grid-2">
            <div className="ad-form-group">
              <label className="ad-form-label">Flight Start Date {renewal ? '(Required)' : '(Optional)'}</label>
              <input
                type="date"
                className="ad-form-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <div className="ad-form-hint">{renewal ? 'Starts at midnight UTC, subject to approval and activation.' : 'Leave blank to start upon activation.'}</div>
            </div>

            <div className="ad-form-group">
              <label className="ad-form-label">Flight End Date {renewal ? '(Required)' : '(Optional)'}</label>
              <input
                type="date"
                className="ad-form-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
              <div className="ad-form-hint">Delivery ends at midnight UTC at the start of this date.</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 32 }}>
            <button type="button" className="ad-btn ad-btn-secondary" onClick={handlePrevStep}>
              ← Back
            </button>
            <button type="button" className="ad-btn ad-btn-primary" onClick={handleNextStep}>
              Next: Creative & Review →
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Creative & Review */}
      {currentStep === 4 && (
        <div className="ad-form-card" style={{ maxWidth: 760, margin: '0 auto' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 6px', color: 'var(--ad-text-main)' }}>
            Step 4: Creative Asset & Campaign Review
          </h2>
          <p style={{ color: 'var(--ad-text-muted)', fontSize: '0.88rem', margin: '0 0 24px' }}>
            Upload your ad creative now or save as draft and upload later from the campaign details page.
          </p>

          {/* Creative upload box */}
          <div className="ad-form-group">
            <label className="ad-form-label">Creative Media File (Images, Videos or MP3)</label>
            <label className="ad-upload-dropzone" style={{ display: 'block' }}>
              <input
                type="file"
                accept="image/*,video/mp4,video/quicktime,video/webm,audio/mpeg,.mp3"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    const file = e.target.files[0];
                    setArtwork(null); setCreativeFile(file);
                    if (!creativeName) setCreativeName(file.name.replace(/\.[^/.]+$/, ''));
                  }
                }}
              />
              <svg viewBox="0 0 24 24" className="ad-upload-icon" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              {creativeFile ? (
                <div>
                  <strong style={{ color: 'var(--ad-primary)', display: 'block', fontSize: '1rem' }}>
                    {creativeFile.name}
                  </strong>
                  <span style={{ fontSize: '0.82rem', color: 'var(--ad-text-muted)' }}>
                    {(creativeFile.size / (1024 * 1024)).toFixed(2)} MB · Click to change file
                  </span>
                </div>
              ) : (
                <div>
                  <strong style={{ display: 'block', fontSize: '1rem', color: 'var(--ad-text-main)', marginBottom: 4 }}>
                    Choose image, video or MP3 file
                  </strong>
                  <span style={{ fontSize: '0.82rem', color: 'var(--ad-text-muted)' }}>
                    MP3 for music audio ads (15–30 seconds, up to 8 MiB, HTTPS link) · Images for banners · Video for Reels
                  </span>
                </div>
              )}
            </label>
          </div>

          <AudioArtworkField audio={creativeFile} onChange={setArtwork} />
          {creativeFile && (
            <div className="ad-form-grid-2">
              <div className="ad-form-group">
                <label className="ad-form-label">Creative Title</label>
                <input
                  type="text"
                  className="ad-form-input"
                  placeholder="Creative title"
                  value={creativeName}
                  onChange={(e) => setCreativeName(e.target.value)}
                />
              </div>

              <div className="ad-form-group">
                <label className="ad-form-label">
                  Destination URL <span className="required">*</span>
                </label>
                <input
                  type="url"
                  className="ad-form-input"
                  placeholder="https://example.com/promo"
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                  required
                />
                <div className="ad-form-hint">Where listeners go when clicking your ad.</div>
              </div>
            </div>
          )}

          {/* Campaign Summary Review */}
          <div style={{ background: 'var(--ad-bg-subtle)', borderRadius: 'var(--ad-radius-md)', padding: 20, margin: '24px 0', border: '1px solid var(--ad-border)' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 12px', color: 'var(--ad-text-main)' }}>
              Campaign Summary
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: '0.85rem' }}>
              <div>
                <span style={{ color: 'var(--ad-text-muted)', display: 'block' }}>Name:</span>
                <strong>{campaignName || '—'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--ad-text-muted)', display: 'block' }}>Objective:</span>
                <strong style={{ textTransform: 'capitalize' }}>{objective.replace(/_/g, ' ')}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--ad-text-muted)', display: 'block' }}>Budget:</span>
                <strong>{formatMoney(Math.round(parseFloat(budgetMajor || '0') * 100), currency)}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--ad-text-muted)', display: 'block' }}>Placements:</span>
                <strong>{selectedPlacementIds.length} Selected</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 32 }}>
            <button type="button" className="ad-btn ad-btn-secondary" onClick={handlePrevStep} disabled={isSubmitting}>
              ← Back
            </button>
            <button
              type="button"
              className="ad-btn ad-btn-primary ad-btn-lg"
              onClick={handleCreateCampaign}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating Campaign...' : 'Create Campaign as Draft'}
            </button>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
