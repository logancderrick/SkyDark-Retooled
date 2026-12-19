import { useState, useEffect, useId } from "react";
import Modal from "./Modal";
import type { Reward } from "../../types/rewards";

interface RewardModalProps {
  open: boolean;
  onClose: () => void;
  /** Parent closes the modal on success; on failure it stays open. */
  onSave: (reward: Omit<Reward, "id">) => void | Promise<void>;
}

export default function RewardModal({
  open,
  onClose,
  onSave,
}: RewardModalProps) {
  const [name, setName] = useState("");
  const [points, setPoints] = useState(0);
  const [saving, setSaving] = useState(false);
  const formId = useId();

  useEffect(() => {
    if (open) {
      setName("");
      setPoints(0);
      setSaving(false);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({ name: name.trim(), points: Math.max(0, points) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add reward"
      variant="slideRight"
      footer={
        <button
          type="submit"
          form={formId}
          disabled={saving}
          className="btn-primary w-full disabled:opacity-60"
        >
          {saving ? "Adding…" : "Add"}
        </button>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label className="block text-sm font-medium text-skydark-text mb-1.5">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input-skydark w-full"
            placeholder="e.g. Ice cream trip"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-skydark-text mb-1.5">Points</label>
          <input
            type="number"
            min={0}
            value={points}
            onChange={(e) => setPoints(parseInt(e.target.value, 10) || 0)}
            className="input-skydark w-full"
          />
        </div>
      </form>
    </Modal>
  );
}
