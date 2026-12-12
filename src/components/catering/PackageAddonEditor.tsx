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
    <div className="space-y-3 bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <PlusCircle className="w-3.5 h-3.5 text-indigo-600" />
            <span>Optional Add-On Upgrades</span>
          </h4>
          <p className="text-[11px] text-slate-500">
            Extra offerings (drinks, sides, platters) billed per guest or flat fee.
          </p>
        </div>
        {!isLocked && (
          <button
            type="button"
            onClick={handleAddAddon}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Upgrade</span>
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {addons.map((addon, idx) => {
          const categoryIcon = CATEGORY_ICONS[addon.category || 'Side'] || CATEGORY_ICONS['Custom'];
          const isPerGuest = (addon.calculation_type || 'per_guest') === 'per_guest';

          return (
            <div 
              key={addon.id || idx} 
              className="p-3 bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition-colors space-y-2.5"
            >
              {/* Row 1: Title, Category, Billing Mode, Delete */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-12 sm:col-span-5">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Upgrade Name
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isLocked}
                    value={addon.name}
                    onChange={(e) => handleUpdateField(idx, 'name', e.target.value)}
                    placeholder="e.g. Fresh Guacamole & Chips"
                    className="w-full text-xs font-semibold px-2.5 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-lg transition-colors focus:outline-none text-slate-900"
                  />
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Category
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-2 z-10 pointer-events-none">
                      {categoryIcon}
                    </span>
                    <select
                      disabled={isLocked}
                      value={addon.category || 'Side'}
                      onChange={(e) => handleUpdateField(idx, 'category', e.target.value)}
                      className="w-full text-xs font-medium pl-7 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none text-slate-800"
                    >
                      {CATEGORIES.map(cat => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Pricing Type
                  </label>
                  <div className="grid grid-cols-2 gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200/80">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleUpdateField(idx, 'calculation_type', 'per_guest')}
                      className={`text-[10px] font-bold py-1 px-1 rounded-md transition-all text-center cursor-pointer ${
                        isPerGuest
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      Per Guest
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleUpdateField(idx, 'calculation_type', 'flat_fee')}
                      className={`text-[10px] font-bold py-1 px-1 rounded-md transition-all text-center cursor-pointer ${
                        !isPerGuest
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      Flat Fee
                    </button>
                  </div>
                </div>

                <div className="hidden sm:flex sm:col-span-1 justify-end">
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAddon(idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Remove add-on option"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Row 2: Rate, Unit Label, Notes */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-5 sm:col-span-3">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Price ($)
                  </label>
                  <div className="relative flex items-center">
                    <DollarSign className="w-3 h-3 absolute left-2 text-slate-400 pointer-events-none" />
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
                      className="w-full text-xs font-bold pl-6 pr-2 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none text-slate-900"
                    />
                  </div>
                </div>

                <div className="col-span-5 sm:col-span-3">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Unit Label
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={addon.unitLabel}
                    onChange={(e) => handleUpdateField(idx, 'unitLabel', e.target.value)}
                    placeholder={isPerGuest ? 'per person' : 'flat fee'}
                    className="w-full text-xs px-2.5 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none text-slate-700"
                  />
                </div>

                <div className="col-span-2 flex sm:hidden justify-end">
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAddon(idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Remove add-on option"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="col-span-12 sm:col-span-6">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Short Note (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={addon.description || ''}
                    onChange={(e) => handleUpdateField(idx, 'description', e.target.value)}
                    placeholder="e.g. Includes warm caramel sauce & napkins"
                    className="w-full text-xs px-2.5 py-1.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none text-slate-700"
                  />
                </div>
              </div>
            </div>
          );
        })}

        {addons.length === 0 && (
          <div className="text-center py-5 px-4 bg-white border border-dashed border-slate-200 rounded-xl">
            <p className="text-xs font-semibold text-slate-500">No optional upgrades added yet</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Add beverage bars, dessert platters, or setup services for extra revenue.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
