import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, UserPlus, Check, X } from 'lucide-react';
import { Customer } from '../../types';
import { validateNepalMobile } from '../../utils/formatters';
import { Button } from './Button';
import { inputBaseClass } from './FormControls';

interface CustomerSearchSelectProps {
  customers: Customer[];
  selectedCustomerId: string;
  branchId: string;
  onSelect: (customer: Customer | null) => void;
  onQuickCreateCustomer: (data: {
    name: string;
    mobile: string;
    address: string;
    branchId: string;
  }) => Customer | Promise<Customer>;
  getBranchName?: (branchId: string) => string;
}

export const CustomerSearchSelect: React.FC<CustomerSearchSelectProps> = ({
  customers,
  selectedCustomerId,
  branchId,
  onSelect,
  onQuickCreateCustomer,
  getBranchName,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const [query, setQuery] = useState(selectedCustomer ? selectedCustomer.name : '');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Inline Quick-Add Customer state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [createError, setCreateError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (selectedCustomer) {
      setQuery(selectedCustomer.name);
    } else if (!dropdownOpen && !creating) {
      setQuery('');
    }
  }, [selectedCustomer, dropdownOpen, creating]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers.slice(0, 10);
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.mobile.includes(q))
      .slice(0, 12);
  }, [customers, query]);

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return customers.some(
      (c) => c.name.toLowerCase() === q || c.mobile === query.trim()
    );
  }, [customers, query]);

  const openInlineCreate = (seedText: string) => {
    const trimmed = seedText.trim();
    const digitsOnly = trimmed.replace(/\D/g, '');
    const looksLikePhone = digitsOnly.length >= 6 && digitsOnly.length === trimmed.replace(/[\s\-+]/g, '').length;

    setNewName(looksLikePhone ? '' : trimmed);
    setNewMobile(looksLikePhone ? digitsOnly.slice(-10) : '');
    setNewAddress('');
    setCreateError('');
    setDropdownOpen(false);
    setCreating(true);

    window.setTimeout(() => {
      if (looksLikePhone) {
        nameInputRef.current?.focus();
      } else {
        mobileInputRef.current?.focus();
      }
    }, 30);
  };

  const handleConfirmQuickCreate = async () => {
    if (saving) return;
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setCreateError('Customer name is required.');
      return;
    }
    const phoneCheck = validateNepalMobile(newMobile, { required: true });
    if (!phoneCheck.valid) {
      setCreateError(phoneCheck.error ?? 'Invalid 10-digit Nepal mobile number.');
      return;
    }
    const existingByPhone = customers.find((c) => c.mobile === phoneCheck.normalized);
    if (existingByPhone) {
      setCreateError(`Mobile ${phoneCheck.normalized} already belongs to ${existingByPhone.name}.`);
      return;
    }

    setSaving(true);
    try {
    const created = await onQuickCreateCustomer({
      name: trimmedName,
      mobile: phoneCheck.normalized,
      address: newAddress.trim(),
      branchId,
    });
    onSelect(created);
    setQuery(created.name);
    setCreating(false);
    setCreateError('');
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Unable to create customer. Please retry.');
    } finally {setSaving(false);}
  };

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => {
            setDropdownOpen(true);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setDropdownOpen(true);
            setCreating(false);
            if (selectedCustomer && val !== selectedCustomer.name) {
              onSelect(null);
            }
          }}
          placeholder="Search customer by name or 10-digit mobile..."
          className="w-full h-9 pl-8 pr-8 text-[13px] text-[#0F172A] bg-white border border-slate-300 rounded-[6px] placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
        />
        {(query || selectedCustomer) && (
          <button
            type="button"
            aria-label="Clear customer"
            onClick={() => {
              setQuery('');
              onSelect(null);
              setCreating(false);
              setDropdownOpen(true);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {dropdownOpen && !creating && (
          <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-[6px] shadow-lg z-40 max-h-60 overflow-y-auto py-1">
            {matches.length > 0 ? (
              matches.map((c) => {
                const isSelected = c.id === selectedCustomerId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelect(c);
                      setQuery(c.name);
                      setDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-slate-50 ${
                      isSelected ? 'bg-[#1E3A8A]/[0.05]' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#0F172A] truncate">
                        {c.name}
                      </div>
                      <div className="text-[11.5px] text-slate-500 font-mono-num truncate">
                        {c.mobile}
                        {getBranchName ? ` · ${getBranchName(c.branchId)}` : ''}
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2 text-[12px] text-slate-500">
                No existing customer found for &ldquo;{query.trim()}&rdquo;.
              </div>
            )}

            {query.trim().length > 0 && !exactMatchExists && (
              <div className="border-t border-slate-100 mt-1 pt-1 px-1.5">
                <button
                  type="button"
                  onClick={() => openInlineCreate(query)}
                  className="w-full px-2.5 py-2 text-left rounded-[5px] bg-[#1E3A8A]/[0.06] hover:bg-[#1E3A8A]/[0.12] text-[#1E3A8A] text-[12.5px] font-medium flex items-center gap-2"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Add &ldquo;{query.trim()}&rdquo; as new customer
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {selectedCustomer && !creating && (
        <div className="flex items-center justify-between text-[12px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-[6px]">
          <span className="text-slate-700 font-medium truncate">{selectedCustomer.name}</span>
          <span className="font-mono-num text-slate-600 shrink-0">{selectedCustomer.mobile}</span>
        </div>
      )}

      {creating && (
        <div className="border border-[#1E3A8A]/30 bg-[#1E3A8A]/[0.025] rounded-[6px] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#1E3A8A] inline-flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              <span>Quick Add New Customer</span>
            </span>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="text-[11.5px] text-slate-500 hover:text-[#0F172A]"
            >
              Cancel
            </button>
          </div>

          {createError && <p role="alert" className="text-[12px] text-[#B91C1C]">{createError}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11.5px] font-medium text-slate-700 mb-1">
                Name <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                ref={nameInputRef}
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className={inputBaseClass}
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-slate-700 mb-1">
                Mobile (10 digits) <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                ref={mobileInputRef}
                type="tel"
                maxLength={10}
                value={newMobile}
                onChange={(e) => setNewMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="98XXXXXXXX"
                className={`${inputBaseClass} font-mono-num`}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-slate-700 mb-1">
              Address (optional)
            </label>
            <input
              type="text"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="City / Area"
              className={inputBaseClass}
            />
          </div>

          <div className="flex justify-end">
            <Button type="button" size="sm" variant="primary" disabled={saving} onClick={handleConfirmQuickCreate}>
              Save & Select Customer
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
