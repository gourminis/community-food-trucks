import React, { useState } from 'react';
import { 
  BookOpen, 
  Plus, 
  Trash2, 
  Edit3, 
  DollarSign, 
  Building2, 
  Check, 
  X, 
  AlertCircle, 
  Volume2, 
  Flame, 
  ShieldCheck, 
  Zap, 
  Search,
  Sparkles
} from 'lucide-react';
import { LocationOrdinance, Location } from '../../types';

interface OrdinanceEditorProps {
  ordinances: LocationOrdinance[];
  locations: Location[];
  onSaveOrdinance: (ord: Omit<LocationOrdinance, 'id' | 'lastUpdated'> & { id?: string }) => Promise<void>;
  onDeleteOrdinance: (id: string) => Promise<void>;
}

export const OrdinanceEditor: React.FC<OrdinanceEditorProps> = ({
  ordinances,
  locations,
  onSaveOrdinance,
  onDeleteOrdinance
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState('City of Bellevue');
  const [locationId, setLocationId] = useState<string>('all');
  const [category, setCategory] = useState<LocationOrdinance['category']>('noise');
  const [penaltyFee, setPenaltyFee] = useState<number>(250);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Deletion Modal state
  const [deleteTarget, setDeleteTarget] = useState<LocationOrdinance | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const resetForm = () => {
    setTitle('');
    setRegion('City of Bellevue');
    setLocationId('all');
    setCategory('noise');
    setPenaltyFee(250);
    setDescription('');
    setIsActive(true);
    setEditingId(null);
    setFormError('');
    setIsFormOpen(false);
  };

  const handleEditClick = (ord: LocationOrdinance) => {
    setEditingId(ord.id);
    setTitle(ord.title);
    setRegion(ord.region || 'City of Bellevue');
    setLocationId(ord.locationId || 'all');
    setCategory(ord.category || 'general');
    setPenaltyFee(ord.penaltyFee);
    setDescription(ord.description);
    setIsActive(ord.isActive);
    setFormError('');
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!title.trim()) {
      setFormError('Please enter an ordinance title.');
      return;
    }
    if (!description.trim()) {
      setFormError('Please provide the statutory description / code text.');
      return;
    }
    if (penaltyFee < 0) {
      setFormError('Penalty fee cannot be negative.');
      return;
    }

    try {
      setIsSubmitting(true);
      const locObj = locations.find(l => l.id === locationId);
      await onSaveOrdinance({
        id: editingId || undefined,
        title: title.trim(),
        region: region.trim() || 'Bellevue Regional',
        locationId: locationId === 'all' ? null : locationId,
        locationName: locationId === 'all' ? 'All Regional Locations' : locObj?.name,
        category,
        penaltyFee: Number(penaltyFee),
        description: description.trim(),
        isActive
      });
      resetForm();
    } catch (e) {
      setFormError('Failed to save ordinance. Please verify inputs.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setIsDeleting(true);
      await onDeleteOrdinance(deleteTarget.id);
      setDeleteTarget(null);
    } catch (e) {
      console.error('Failed to delete ordinance:', e);
    } finally {
      setIsDeleting(false);
    }
  };

  const getCategoryIcon = (cat?: string) => {
    switch (cat) {
      case 'noise':
        return <Volume2 className="w-4 h-4 text-purple-600" />;
      case 'fire_safety':
        return <Flame className="w-4 h-4 text-rose-600" />;
      case 'power_generators':
        return <Zap className="w-4 h-4 text-amber-600" />;
      default:
        return <ShieldCheck className="w-4 h-4 text-emerald-600" />;
    }
  };

  const filteredOrdinances = ordinances.filter(ord => {
    const matchesSearch = 
      ord.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ord.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (ord.region && ord.region.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCat = selectedCategory === 'all' || ord.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center font-black">
              <BookOpen className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Location Ordinances & Statutory Rules</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Define, update, and publish city codes, acoustic thresholds, grease containment mandates, and penalty schedules.
          </p>
        </div>

        <button
          id="btn-create-ordinance"
          onClick={() => {
            resetForm();
            setIsFormOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-xs transition-colors text-xs shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Ordinance</span>
        </button>
      </div>

      {/* SEARCH AND CATEGORY FILTER */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="search-ordinances"
            type="text"
            placeholder="Search ordinances, city codes, keywords..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {['all', 'noise', 'fire_safety', 'waste_grease', 'power_generators'].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                selectedCategory === cat 
                  ? 'bg-blue-600 text-white shadow-2xs' 
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat === 'all' ? 'All Directives' : cat.replace('_', ' ').toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* ORDINANCE LISTING CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredOrdinances.map((ord) => (
          <div 
            key={ord.id}
            className={`bg-white rounded-3xl p-6 border transition-all shadow-xs flex flex-col justify-between ${
              ord.isActive ? 'border-slate-200' : 'border-slate-200 opacity-60 bg-slate-50/50'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center">
                    {getCategoryIcon(ord.category)}
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      {ord.region || 'Regional'}
                    </span>
                    <h3 className="font-extrabold text-sm text-slate-900 leading-snug">{ord.title}</h3>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 font-black text-slate-900 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl text-xs">
                    <DollarSign className="w-3.5 h-3.5 -mr-1" />
                    <span>{ord.penaltyFee}</span>
                    <span className="text-[10px] font-medium text-emerald-600 ml-0.5">fine</span>
                  </div>
                </div>
              </div>

              {/* Location Tag */}
              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>{ord.locationName || 'Applicable to All Regional Sites'}</span>
              </div>

              {/* Rich text area presentation */}
              <div className="bg-slate-50/80 rounded-2xl p-3.5 border border-slate-100 text-xs text-slate-700 font-medium leading-relaxed">
                {ord.description}
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 text-xs">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${ord.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <span className="font-bold text-slate-600 text-[11px]">
                  {ord.isActive ? 'Enforced in Ordinance Register' : 'Draft / Inactive'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  id={`btn-edit-ordinance-${ord.id}`}
                  onClick={() => handleEditClick(ord)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  id={`btn-delete-ordinance-${ord.id}`}
                  onClick={() => setDeleteTarget(ord)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* MODAL: ADD / EDIT ORDINANCE FORM */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <form onSubmit={handleFormSubmit} className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5 my-8 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2 text-blue-600">
                <BookOpen className="w-5 h-5" />
                <h3 className="text-lg font-black text-slate-900">
                  {editingId ? 'Edit Location Ordinance' : 'Create Location Ordinance'}
                </h3>
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Ordinance Title & Statutory Reference <span className="text-rose-500">*</span>
              </label>
              <input
                id="input-ord-title"
                type="text"
                required
                placeholder="e.g. Inverter-Grade Generator Acoustic Ceiling (BCC 9.18)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Enforcing Municipality / Region
                </label>
                <input
                  id="input-ord-region"
                  type="text"
                  placeholder="e.g. City of Bellevue Code Enforcement"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Target Specific Location
                </label>
                <select
                  id="select-ord-location"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
                >
                  <option value="all">All Regional Sites (Blanket Rule)</option>
                  {locations.map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  id="select-ord-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
                >
                  <option value="noise">Noise & Acoustics</option>
                  <option value="fire_safety">Fire Safety & Extinguishers</option>
                  <option value="waste_grease">Grease Mats & Disposal</option>
                  <option value="power_generators">Power & Generators</option>
                  <option value="parking_ingress">Ingress & Parking</option>
                  <option value="health_sanitation">Health & Food Safety</option>
                  <option value="general">General Site Standards</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Standard Penalty Fee ($ USD) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">$</span>
                  <input
                    id="input-ord-penalty"
                    type="number"
                    min={0}
                    step={25}
                    required
                    value={penaltyFee}
                    onChange={(e) => setPenaltyFee(Number(e.target.value))}
                    className="w-full pl-8 pr-3.5 py-2.5 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Full Statutory Description / Operational Directive <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="textarea-ord-description"
                required
                rows={4}
                placeholder="Detail the exact measurement protocols, distances, required equipment standards, and immediate remediation steps..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none leading-relaxed"
              />
            </div>

            <div className="flex items-center gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              <input
                id="checkbox-ord-active"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded-md focus:ring-blue-500 border-slate-300 cursor-pointer"
              />
              <label htmlFor="checkbox-ord-active" className="text-xs font-bold text-slate-800 cursor-pointer select-none">
                Active & Enforced (Check to include in automated compliance audits and spot guidelines)
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                id="btn-submit-ordinance"
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black px-6 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <span>Saving...</span>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{editingId ? 'Update Ordinance' : 'Save Ordinance'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CONFIRMATION MODAL FOR DELETING ORDINANCE */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center font-bold">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">Delete Ordinance</h3>
                <p className="text-xs text-slate-500 font-medium">Confirm Rule Deletion</p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-2">
              <div className="font-extrabold text-slate-900">{deleteTarget.title}</div>
              <div className="text-slate-600 line-clamp-2">{deleteTarget.description}</div>
            </div>

            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              Are you sure you want to permanently delete this municipal ordinance rule? Food truck operators will no longer be prompted for this standard during spot checkout.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-delete-ordinance"
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Delete Ordinance'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
