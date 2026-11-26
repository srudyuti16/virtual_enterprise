import React, { useState, useEffect } from 'react';
import {
  Building2,
  User as UserIcon,
  Server,
  Target,
  Plus,
  X,
  CheckCircle2,
  Trash2,
  Lock,
} from 'lucide-react';
import { Enterprise, BusinessStage } from '../../types/auth';
import { useAuthStore } from '../../stores/useAuthStore';
import { authApi } from '../../api/authApi';
import { HealthStatus } from '../HealthStatus';
import { Button, Card, CardHeader, ConfirmDialog } from '../ui';
import { toast } from '../../stores/useToastStore';

interface SettingsViewProps {
  business: Enterprise | null;
}

const STAGES: BusinessStage[] = ['IDEATION', 'MVP', 'EARLY_STAGE', 'GROWTH', 'SCALE'];

export const SettingsView: React.FC<SettingsViewProps> = ({ business }) => {
  const { user, updateBusiness, deleteBusiness, updateProfile } = useAuthStore();
  const [section, setSection] = useState<'WORKSPACE' | 'PROFILE' | 'SYSTEM'>('WORKSPACE');

  // Workspace Form State
  const [name, setName] = useState(business?.name || '');
  const [description, setDescription] = useState(business?.description || '');
  const [stage, setStage] = useState<BusinessStage>(business?.stage || 'MVP');
  const [industry, setIndustry] = useState(business?.industry || '');
  const [budgetCap, setBudgetCap] = useState(business?.global_budget_cap || 5000);
  const [goals, setGoals] = useState<string[]>(business?.goals || []);
  const [newGoal, setNewGoal] = useState('');
  const [isSavingBiz, setIsSavingBiz] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Profile Form State
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  // Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    if (business) {
      setName(business.name);
      setDescription(business.description || '');
      setStage(business.stage);
      setIndustry(business.industry);
      setBudgetCap(business.global_budget_cap);
      setGoals(business.goals || []);
    }
  }, [business]);

  const handleAddGoal = () => {
    if (newGoal.trim()) {
      setGoals((prev) => [...prev, newGoal.trim()]);
      setNewGoal('');
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setIsSavingBiz(true);
    try {
      await updateBusiness(business.id, {
        name: name.trim(),
        description: description.trim(),
        stage,
        industry: industry.trim(),
        global_budget_cap: Number(budgetCap),
        goals,
      });
      toast.success('Workspace settings saved');
    } catch (err: any) {
      toast.error('Failed to save workspace settings', err.message);
    } finally {
      setIsSavingBiz(false);
    }
  };

  const handleDeleteBusiness = async () => {
    if (!business) return;
    setIsDeleting(true);
    try {
      await deleteBusiness(business.id);
      setIsDeleteConfirmOpen(false);
      toast.info(`Deleted enterprise "${business.name}"`);
    } catch (err: any) {
      toast.error('Failed to delete workspace', err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingProfile(true);
    try {
      await updateProfile(fullName.trim(), avatarUrl.trim() || undefined);
      toast.success('Founder profile updated');
    } catch (err: any) {
      toast.error('Failed to update profile', err.message);
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.warning('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.warning('Password confirmation does not match');
      return;
    }
    setIsChangingPassword(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated cleanly');
    } catch (err: any) {
      toast.error('Password change failed', err.response?.data?.detail || err.message);
    } finally {
      setIsChangingPassword(false);
    }
  };

  const navItems: { id: 'WORKSPACE' | 'PROFILE' | 'SYSTEM'; label: string; icon: React.ReactNode }[] = [
    { id: 'WORKSPACE', label: 'Workspace & Goals', icon: <Building2 className="w-4 h-4" /> },
    { id: 'PROFILE', label: 'Founder Profile & Security', icon: <UserIcon className="w-4 h-4" /> },
    { id: 'SYSTEM', label: 'System Telemetry', icon: <Server className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage enterprise parameters, budget caps, security credentials, and platform diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Settings Sub-navigation */}
        <Card padding="sm" className="space-y-1">
          {navItems.map((item) => {
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className={isActive ? 'text-indigo-600' : 'text-slate-400'}>
                  {item.icon}
                </span>
                {item.label}
              </button>
            );
          })}
        </Card>

        {/* Settings Panel Content */}
        <div className="lg:col-span-3 space-y-6">
          {section === 'WORKSPACE' && business && (
            <Card padding="lg">
              <CardHeader
                title="Enterprise Configuration"
                subtitle={`Update strategic settings and operating limits for ${business.name}`}
                icon={<Building2 className="w-4 h-4 text-indigo-600" />}
              />

              <form onSubmit={handleSaveBusiness} className="mt-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Company Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Industry Domain
                    </label>
                    <input
                      type="text"
                      required
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Venture Stage
                    </label>
                    <select
                      value={stage}
                      onChange={(e) => setStage(e.target.value as BusinessStage)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Global Budget Cap ({business.primary_currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={budgetCap}
                      onChange={(e) => setBudgetCap(Number(e.target.value))}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Business Description
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-indigo-600" />
                    Strategic Corporate Goals
                  </label>
                  <div className="space-y-1.5 mb-2.5">
                    {goals.map((g, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-800"
                      >
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          {g}
                        </span>
                        <button
                          type="button"
                          onClick={() => setGoals((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newGoal}
                      onChange={(e) => setNewGoal(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddGoal())}
                      placeholder="Add new corporate goal..."
                      className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={handleAddGoal}
                    >
                      Add
                    </Button>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => setIsDeleteConfirmOpen(true)}
                  >
                    Delete Workspace
                  </Button>

                  <Button type="submit" variant="primary" size="md" loading={isSavingBiz}>
                    Save Configuration
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {section === 'WORKSPACE' && !business && (
            <Card padding="lg" className="text-center text-xs text-slate-500">
              Create or select an enterprise workspace first to configure settings.
            </Card>
          )}

          {section === 'PROFILE' && user && (
            <div className="space-y-6">
              <Card padding="lg">
                <CardHeader
                  title="Founder Profile"
                  subtitle={user.email}
                  icon={<UserIcon className="w-4 h-4 text-indigo-600" />}
                />
                <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Avatar Image URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        placeholder="https://example.com/photo.jpg"
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" size="sm" loading={isUpdatingProfile}>
                      Save Profile
                    </Button>
                  </div>
                </form>
              </Card>

              <Card padding="lg">
                <CardHeader
                  title="Security & Password"
                  subtitle="Rotate your founder executive authentication credentials"
                  icon={<Lock className="w-4 h-4 text-amber-600" />}
                />
                <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        New Password (min 8 chars)
                      </label>
                      <input
                        type="password"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="secondary" size="sm" loading={isChangingPassword}>
                      Update Password
                    </Button>
                  </div>
                </form>
              </Card>
            </div>
          )}

          {section === 'SYSTEM' && <HealthStatus />}
        </div>
      </div>

      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleDeleteBusiness}
        loading={isDeleting}
        title={`Delete "${business?.name}"?`}
        description="This permanently removes the virtual enterprise, organizational hierarchy, AI employees, and tasks. This cannot be undone."
        confirmLabel="Delete Enterprise"
        variant="danger"
      />
    </div>
  );
};
