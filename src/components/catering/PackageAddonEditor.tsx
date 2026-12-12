import React from 'react';
import { 
  Plus, 
  Trash2, 
  PlusCircle, 
  DollarSign, 
  Coffee, 
  Utensils, 
  Cookie, 
  Wrench, 
  Layers, 
  HelpCircle,
  Tag
} from 'lucide-react';
import { AddOnItem } from '../../types';

interface PackageAddonEditorProps {
  addons: AddOnItem[];
  onChange: (updatedAddons: AddOnItem[]) => void;
  isLocked?: boolean;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  Drink: <Coffee className="w-3.5 h-3.5 text-blue-600" />,
  Drinks: <Coffee className="w-3.5 h-3.5 text-blue-600" />,
  Side: <Utensils className="w-3.5 h-3.5 text-amber-600" />,
  Sides: <Utensils className="w-3.5 h-3.5 text-amber-600" />,
  Dessert: <Cookie className="w-3.5 h-3.5 text-pink-600" />,
  Desserts: <Cookie className="w-3.5 h-3.5 text-pink-600" />,
  Service: <Wrench className="w-3.5 h-3.5 text-indigo-600" />,
  Equipment: <Layers className="w-3.5 h-3.5 text-slate-600" />,
  Custom: <Tag className="w-3.5 h-3.5 text-neutral-600" />,
};

const CATEGORIES = [
  { value: 'Side', label: 'Side' },
  { value: 'Drink', label: 'Drink' },
  { value: 'Dessert', label: 'Dessert' },
  { value: 'Service', label: 'Service' },
  { value: 'Equipment', label: 'Equipment' },
  { value: 'Custom', label: 'Custom' },
];

export const PackageAddonEditor: React.FC<PackageAddonEditorProps> = ({
  addons,
  onChange,
  isLocked = false
}) => {
  const handleAddAddon = () => {
    const newAddon: AddOnItem = {
      id: `addon-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: '',
      category: 'Side',
      pricePerUnit: 4.5,
      calculation_type: 'per_guest',
      unitLabel: 'per person',
      description: ''
    };
    onChange([...addons, newAddon]);
  };

  const handleUpdateField = (index: number, field: keyof AddOnItem, value: any) => {
    const updated = [...addons];
    const item = { ...updated[index], [field]: value };

    // Auto-update standard unit labels depending on calculation type to prevent confusion
    if (field === 'calculation_type') {
      if (value === 'per_guest') {
        item.unitLabel = 'per person';
      } else if (value === 'flat_fee') {
        item.unitLabel = 'flat fee';
      }
    }

    updated[index] = item;
    onChange(updated);
  };

  const handleRemoveAddon = (index: number) => {
    onChange(addons.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4 bg-neutral-50/70 p-5 rounded-2xl border border-neutral-200">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-800 flex items-center gap-1.5">
            <PlusCircle className="w-4 h-4 text-amber-500" />
            <span>Optional Add-On Upgrades Builder</span>
          </h4>
          <p className="text-2xs text-neutral-500">
            Configure extra offerings (Drinks, Sides, Platters) with guest-based or flat rate billing methods.
          </p>
        </div>
        {!isLocked && (
          <button
            type="button"
            onClick={handleAddAddon}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-lg text-2xs font-bold transition-all hover:scale-[1.02] shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Upgrade Add-on</span>
          </button>
        )}
      </div>

      <div className="space-y-3">
        {addons.map((addon, idx) => {
          const categoryIcon = CATEGORY_ICONS[addon.category || 'Side'] || CATEGORY_ICONS['Custom'];
          const isPerGuest = (addon.calculation_type || 'per_guest') === 'per_guest';

          return (
            <div 
              key={addon.id || idx} 
              className="p-3.5 bg-white rounded-xl border border-neutral-200/80 hover:border-neutral-300 transition-colors space-y-3 shadow-xs"
            >
              {/* Row 1: Name, Category, Calculation Type */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                {/* Addon Name */}
                <div className="md:col-span-5">
                  <label className="block text-3xs font-extrabold uppercase text-neutral-400 mb-1">
                    Add-on Item Title
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={addon.name}
                    onChange={(e) => handleUpdateField(idx, 'name', e.target.value)}
                    placeholder="e.g. Handmade Churros / Fruit Skewers Platter"
                    className="w-full text-xs font-bold px-3 py-1.5 bg-neutral-50 hover:bg-neutral-100/50 focus:bg-white border border-neutral-200 focus:border-amber-500 rounded-lg transition-colors focus:outline-none"
                  />
                </div>

                {/* Category Selector */}
                <div className="md:col-span-3">
                  <label className="block text-3xs font-extrabold uppercase text-neutral-400 mb-1">
                    Category Group
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-2.5 z-10 pointer-events-none">
                      {categoryIcon}
                    </span>
                    <select
                      disabled={isLocked}
                      value={addon.category || 'Side'}
                      onChange={(e) => handleUpdateField(idx, 'category', e.target.value)}
                      className="w-full text-xs font-semibold pl-8 pr-2 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg uppercase tracking-wider focus:border-amber-500 focus:outline-none"
                    >
                      {CATEGORIES.map(cat => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Calculation Mode Toggle */}
                <div className="md:col-span-4">
                  <label className="block text-3xs font-extrabold uppercase text-neutral-400 mb-1">
                    Calculation Logic
                  </label>
                  <div className="grid grid-cols-2 gap-1 bg-neutral-100 p-0.5 rounded-lg border border-neutral-200/40">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleUpdateField(idx, 'calculation_type', 'per_guest')}
                      className={`text-[10px] font-bold py-1 px-1.5 rounded-md transition-all text-center uppercase tracking-wide ${
                        isPerGuest
                          ? 'bg-white text-amber-900 shadow-xs'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      Per Guest
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleUpdateField(idx, 'calculation_type', 'flat_fee')}
                      className={`text-[10px] font-bold py-1 px-1.5 rounded-md transition-all text-center uppercase tracking-wide ${
                        !isPerGuest
                          ? 'bg-white text-amber-900 shadow-xs'
                          : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      Flat Fee
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Price, Unit Label, Custom Description, Delete Button */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                {/* Rate/Price */}
                <div className="md:col-span-3 relative">
                  <label className="block text-3xs font-extrabold uppercase text-neutral-400 mb-1">
                    Rate per Unit
                  </label>
                  <div className="relative flex items-center">
                    <DollarSign className="w-3.5 h-3.5 absolute left-2.5 text-neutral-400 pointer-events-none" />
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      disabled={isLocked}
                      value={addon.pricePerUnit !== undefined && addon.pricePerUnit !== null ? String(addon.pricePerUnit) : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || /^\d*\.?\d*$/.test(val)) {
                          handleUpdateField(idx, 'pricePerUnit', val);
                        }
                      }}
                      onBlur={(e) => {
                        const parsed = parseFloat(e.target.value);
                        handleUpdateField(idx, 'pricePerUnit', isNaN(parsed) ? 0 : parsed);
                      }}
                      placeholder="0.00"
                      className="w-full text-xs font-extrabold pl-7 pr-2 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Unit Label Override */}
                <div className="md:col-span-3">
                  <label className="block text-3xs font-extrabold uppercase text-neutral-400 mb-1">
                    Unit Label
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={addon.unitLabel}
                    onChange={(e) => handleUpdateField(idx, 'unitLabel', e.target.value)}
                    placeholder={isPerGuest ? 'per person' : 'flat rate'}
                    className="w-full text-xs font-medium px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {/* Short Description */}
                <div className="md:col-span-5">
                  <label className="block text-3xs font-extrabold uppercase text-neutral-400 mb-1">
                    Add-on Description / Accommodations
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={addon.description || ''}
                    onChange={(e) => handleUpdateField(idx, 'description', e.target.value)}
                    placeholder="e.g. Includes warm caramel sauce and napkins"
                    className="w-full text-xs px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {/* Remove Button */}
                <div className="md:col-span-1 text-right pt-4">
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAddon(idx)}
                      className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                      title="Remove add-on option"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {addons.length === 0 && (
          <div className="text-center py-6 px-4 bg-white border border-dashed border-neutral-200 rounded-xl">
            <PlusCircle className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
            <p className="text-xs font-bold text-neutral-500">No Upgrades Defined</p>
            <p className="text-[11px] text-neutral-400 max-w-xs mx-auto mt-0.5">
              Offer optional beverage bars, dessert tables, or setup services for extra revenue.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
