'use client';

import React, { useState } from 'react';
import {
  X,
  User,
  Mail,
  Phone,
  Building2,
  MapPin,
  Linkedin,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Briefcase,
  Lightbulb,
  Users,
  Calendar,
} from 'lucide-react';
import { PublicParticipantInfo, EVENT_TYPES } from '@/lib/types';
import { isSuperAdminUser } from '@/lib/eventStatus';

interface EditProfileModalProps {
  user: PublicParticipantInfo;
  activeEnrollmentId?: string;
  onClose: () => void;
  onSaved: (updatedUser: PublicParticipantInfo) => void;
}

const TOPIC_DOMAINS = [
  'AI / Machine Learning',
  'Cloud Computing & DevOps',
  'Cybersecurity & Blockchain',
  'Full-Stack & Web3',
  'IoT & Smart Hardware',
  'Data Science & Analytics',
  'FinTech & HealthTech',
  'General / Open Innovation',
];

export default function EditProfileModal({
  user,
  activeEnrollmentId,
  onClose,
  onSaved,
}: EditProfileModalProps) {
  const isSuperAdmin = isSuperAdminUser(user);
  const category = user.category || 'PARTICIPANT';

  const [formData, setFormData] = useState({
    name: user.name || '',
    email: user.email || '',
    contact: user.contact || '',
    college: user.college || '',
    organization: user.organization || '',
    location: user.location || '',
    state: user.state || '',
    country: user.country || 'India',
    pincode: user.pincode || '',
    teamName: user.teamName || '',
    topicTitle: user.topicTitle || '',
    topicDomain: user.topicDomain || 'AI / Machine Learning',
    designation: user.designation || '',
    specialization: user.specialization || '',
    technicalResponsibility: user.technicalResponsibility || '',
    committeeRole: user.committeeRole || '',
    linkedinUrl: user.linkedinUrl || '',
    assignedEvent: user.assignedEvent || user.presentedOn || '',
    eventType: user.eventType || 'Hackathon',
    eventRounds: user.eventRounds || '',
    eventDates: user.eventDates || '',
    eventPrizes: user.eventPrizes || '',
    eventDescription: user.eventDescription || '',
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!formData.name.trim() || !formData.contact.trim()) {
      setError('Full Name and Contact Number are required.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/profile/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          ...(activeEnrollmentId ? { enrollmentId: activeEnrollmentId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save profile details.');
      }

      setSuccess(
        data.message || 'Your profile details have been updated successfully!'
      );
      if (data.user) {
        onSaved(data.user);
      }
      setTimeout(() => {
        onClose();
      }, 650);
    } catch (err: any) {
      setError(err?.message || 'Error updating profile details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-aveeranex-card border border-aveeranex-cyan/40 rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white transition-colors"
          aria-label="Close Edit Profile Modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-5">
          <div className="flex items-center gap-3 pr-10">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-aveeranex-teal to-cyan-400 flex items-center justify-center text-slate-950 font-black shadow-lg shrink-0">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-950 border border-cyan-800 text-cyan-300 text-[10px] font-mono font-bold uppercase">
                {isSuperAdmin ? 'SUPER ADMIN PROFILE' : `${category.replace(/_/g, ' ')} PROFILE`}
              </span>
              <h3 className="text-xl font-extrabold text-white mt-1">
                Edit Registration &amp; Profile Details
              </h3>
              <p className="text-xs text-slate-400">
                Correct any spelling mistakes or mis-entries. Changes reflect immediately on your profile, tickets, and future certificates.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5 text-xs">
            {/* Common Identity & Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Full Name <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    name="name"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Email Address <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    name="email"
                    required
                    readOnly={isSuperAdmin}
                    value={formData.email}
                    onChange={handleChange}
                    className={`w-full pl-9 pr-3 py-2 rounded-xl border outline-none ${
                      isSuperAdmin
                        ? 'bg-slate-950 border-slate-800 text-slate-400 cursor-not-allowed'
                        : 'bg-slate-900 border-slate-700 text-white focus:border-aveeranex-cyan'
                    }`}
                  />
                </div>
                {isSuperAdmin && (
                  <p className="text-[10px] text-slate-500 mt-1">
                    Super Admin login email is protected.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Contact / WhatsApp Number <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    name="contact"
                    required
                    value={formData.contact}
                    onChange={handleChange}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  LinkedIn Profile URL <span className="text-slate-500">(Optional)</span>
                </label>
                <div className="relative">
                  <Linkedin className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="url"
                    name="linkedinUrl"
                    value={formData.linkedinUrl}
                    onChange={handleChange}
                    placeholder="https://linkedin.com/in/your-profile"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>
            </div>

            {/* Institution / Organization & Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  College / University / Institution
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    name="college"
                    value={formData.college}
                    onChange={handleChange}
                    placeholder="e.g. IIT Madras / Woxsen University"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Organization / Company
                </label>
                <div className="relative">
                  <Briefcase className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    name="organization"
                    value={formData.organization}
                    onChange={handleChange}
                    placeholder="e.g. Aveeranex / Corporate Partner"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  City / Location
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  State
                </label>
                <input
                  type="text"
                  name="state"
                  value={formData.state}
                  onChange={handleChange}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Country
                </label>
                <input
                  type="text"
                  name="country"
                  value={formData.country}
                  onChange={handleChange}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  PIN / Postal Code
                </label>
                <input
                  type="text"
                  name="pincode"
                  value={formData.pincode}
                  onChange={handleChange}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                />
              </div>
            </div>

            {/* Participant-specific details */}
            {!isSuperAdmin && category === 'PARTICIPANT' && (
              <div className="space-y-4 pt-2 border-t border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">
                      Team Name <span className="text-slate-500">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        name="teamName"
                        value={formData.teamName}
                        onChange={handleChange}
                        placeholder="e.g. Neural Nexians"
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">
                      Topic Domain / Track
                    </label>
                    <select
                      name="topicDomain"
                      value={formData.topicDomain}
                      onChange={handleChange}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                    >
                      {TOPIC_DOMAINS.map((dom) => (
                        <option key={dom} value={dom}>
                          {dom}
                        </option>
                      ))}
                      {!TOPIC_DOMAINS.includes(formData.topicDomain) && formData.topicDomain && (
                        <option value={formData.topicDomain}>{formData.topicDomain}</option>
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Topic / Project Title <span className="text-slate-500">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Lightbulb className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      name="topicTitle"
                      value={formData.topicTitle}
                      onChange={handleChange}
                      placeholder="e.g. Edge AI Real-Time Diagnostics"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Super Admin designation */}
            {isSuperAdmin && (
              <div className="pt-2 border-t border-slate-800">
                <label className="block font-semibold text-slate-300 mb-1">
                  Designation / Title
                </label>
                <input
                  type="text"
                  name="designation"
                  value={formData.designation}
                  onChange={handleChange}
                  placeholder="Director & Super Admin"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                />
              </div>
            )}

            {/* Mentor / Jury details */}
            {!isSuperAdmin && category === 'MENTOR_JURY' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    name="designation"
                    value={formData.designation}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Specialization Domain
                  </label>
                  <input
                    type="text"
                    name="specialization"
                    value={formData.specialization}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-300 mb-1">
                    Assigned Event
                  </label>
                  <input
                    type="text"
                    name="assignedEvent"
                    value={formData.assignedEvent}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>
            )}

            {/* Technical Coordinator details */}
            {!isSuperAdmin && category === 'TECHNICAL_COORDINATOR' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Technical Responsibility
                  </label>
                  <input
                    type="text"
                    name="technicalResponsibility"
                    value={formData.technicalResponsibility}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Department / Tech Domain
                  </label>
                  <input
                    type="text"
                    name="topicDomain"
                    value={formData.topicDomain}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-300 mb-1">
                    Assigned Event
                  </label>
                  <input
                    type="text"
                    name="assignedEvent"
                    value={formData.assignedEvent}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                  />
                </div>
              </div>
            )}

            {/* Event Coordinator & Host Admin details */}
            {!isSuperAdmin && (category === 'EVENT_COORDINATOR' || category === 'ADMIN') && (
              <div className="space-y-4 pt-2 border-t border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {category === 'EVENT_COORDINATOR' ? (
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">
                        Committee Role / Responsibility
                      </label>
                      <input
                        type="text"
                        name="committeeRole"
                        value={formData.committeeRole}
                        onChange={handleChange}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">
                        Designation
                      </label>
                      <input
                        type="text"
                        name="designation"
                        value={formData.designation}
                        onChange={handleChange}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">
                      Event Format
                    </label>
                    <select
                      name="eventType"
                      value={formData.eventType}
                      onChange={handleChange}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                    >
                      {EVENT_TYPES.map((et) => (
                        <option key={et} value={et}>
                          {et}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-300 mb-1">
                      Hosted Event Name
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        name="assignedEvent"
                        value={formData.assignedEvent}
                        onChange={handleChange}
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">
                      Rounds
                    </label>
                    <input
                      type="text"
                      name="eventRounds"
                      value={formData.eventRounds}
                      onChange={handleChange}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">
                      Event Dates
                    </label>
                    <input
                      type="text"
                      name="eventDates"
                      value={formData.eventDates}
                      onChange={handleChange}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-300 mb-1">
                      Winning Prizes
                    </label>
                    <input
                      type="text"
                      name="eventPrizes"
                      value={formData.eventPrizes}
                      onChange={handleChange}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-300 mb-1">
                      Event Description &amp; Rules
                    </label>
                    <textarea
                      rows={3}
                      name="eventDescription"
                      value={formData.eventDescription}
                      onChange={handleChange}
                      className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-aveeranex-cyan"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-aveeranex-teal to-aveeranex-cyan hover:brightness-110 text-slate-950 font-extrabold shadow-lg disabled:opacity-50 transition-all"
              >
                {saving ? 'Saving Changes...' : 'Save Updated Details'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
