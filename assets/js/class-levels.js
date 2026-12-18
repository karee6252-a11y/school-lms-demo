/* Bristol — class level + section taxonomy (mirrors backend) */
(function () {
  const CLASS_LEVELS = [
    { id: 'pre-kg', label: 'Pre-KG', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }, { id: '1c', label: '1c' }] },
    { id: 'kg-1', label: 'KG 1', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }, { id: '1c', label: '1c' }, { id: '1d', label: '1d' }, { id: '1e', label: '1e' }, { id: '1f', label: '1f' }] },
    { id: 'kg-2', label: 'KG 2', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }, { id: '2a', label: '2a' }, { id: '2b', label: '2b' }, { id: '2c', label: '2c' }, { id: '2d', label: '2d' }, { id: '2e', label: '2e' }] },
    { id: 'grade-1', label: 'Grade 1', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }, { id: '1c', label: '1c' }, { id: '1d', label: '1d' }, { id: '1e', label: '1e' }] },
    { id: 'grade-2', label: 'Grade 2', sections: [{ id: '2a', label: '2a' }, { id: '2b', label: '2b' }, { id: '2c', label: '2c' }, { id: '2d', label: '2d' }, { id: '2e', label: '2e' }, { id: '2f', label: '2f' }] },
    { id: 'grade-3', label: 'Grade 3', sections: [{ id: '3a', label: '3a' }, { id: '3b', label: '3b' }, { id: '3c', label: '3c' }, { id: '3d', label: '3d' }, { id: '3e', label: '3e' }, { id: '3f', label: '3f' }] },
    { id: 'grade-4', label: 'Grade 4', sections: [{ id: '4a', label: '4a' }, { id: '4b', label: '4b' }, { id: '4c', label: '4c' }, { id: '4d', label: '4d' }] },
    { id: 'grade-5', label: 'Grade 5', sections: [{ id: '5a', label: '5a' }, { id: '5b', label: '5b' }, { id: '5c', label: '5c' }] },
    { id: 'grade-6', label: 'Grade 6', sections: [{ id: '6a', label: '6a' }, { id: '6b', label: '6b' }] },
    { id: 'prep-1', label: 'Prep 1', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }] },
    { id: 'prep-2', label: 'Prep 2', sections: [{ id: '2a', label: '2a' }, { id: '2b', label: '2b' }] },
    { id: 'prep-3', label: 'Prep 3', sections: [{ id: '3a', label: '3a' }] },
    { id: 'secondary-1', label: 'Secondary 1', sections: [{ id: '1a', label: '1a' }] },
  ];

  /* Stage → CLASS_LEVELS ids. Must match backend utils/reportScope.js REPORT_STAGES. */
  const STAGES = [
    { id: 'kg', label: 'Kindergarten', levelIds: ['pre-kg', 'kg-1', 'kg-2'] },
    { id: 'primary', label: 'Primary', levelIds: ['grade-1', 'grade-2', 'grade-3', 'grade-4', 'grade-5', 'grade-6'] },
    { id: 'prep', label: 'Prep', levelIds: ['prep-1', 'prep-2', 'prep-3'] },
    { id: 'secondary', label: 'Secondary', levelIds: ['secondary-1'] },
  ];

  function levelsForStage(stageId, pool = CLASS_LEVELS) {
    const stage = STAGES.find((s) => s.id === stageId);
    return stage ? pool.filter((l) => stage.levelIds.includes(l.id)) : pool;
  }

  function isKgStageAdminUser(user) {
    if (!user || user.role !== 'admin') return false;
    const meta = user.metadata || {};
    if (meta.kgStageAdmin === true || meta.kg_stage_admin === true) return true;
    const scope = String(meta.scope || meta.hodStage || meta.stage || '').toLowerCase().trim();
    return /^(kg|kindergarten|pre-?kg|kg-?only|kg-?stage)$/.test(scope);
  }

  function levelsForUser(user) {
    if (isKgStageAdminUser(user)) {
      return CLASS_LEVELS.filter((l) => l.id === 'pre-kg' || String(l.id || '').startsWith('kg-'));
    }
    return CLASS_LEVELS;
  }

  function classLabel(levelId, sectionId) {
    const level = CLASS_LEVELS.find((l) => l.id === levelId);
    if (!level) return '';
    const sid = String(sectionId || '').trim();
    if (!sid) return level.label;
    const section = level.sections.find((s) => s.id === sid || s.label === sid);
    if (!section) return `${level.label} — ${sid}`;
    return `${level.label} — ${section.label}`;
  }

  /** Mount cascading grade + section selects inside a container */
  function mountClassPicker(container, {
    levelId = 'class-level',
    sectionId = 'class-section',
    required = true,
    levels,
  } = {}) {
    if (!container) return;
    const user = window.BLSAuth?.currentUser || null;
    const pool = Array.isArray(levels) && levels.length ? levels : levelsForUser(user);
    container.innerHTML = `
      <div class="form-row">
        <div class="form-group"><label>Grade Level — المرحلة *</label>
          <select class="form-control" id="${levelId}" ${required ? 'required' : ''}>
            <option value="">— Select grade —</option>
            ${pool.map((l) => `<option value="${l.id}">${l.label}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Section — الفصل *</label>
          <select class="form-control" id="${sectionId}" ${required ? 'required' : ''} disabled>
            <option value="">— Select section —</option>
          </select>
        </div>
      </div>`;
    const levelSel = container.querySelector(`#${levelId}`);
    const sectionSel = container.querySelector(`#${sectionId}`);
    levelSel.addEventListener('change', () => {
      const level = pool.find((l) => l.id === levelSel.value) || CLASS_LEVELS.find((l) => l.id === levelSel.value);
      sectionSel.innerHTML = '<option value="">— Select section —</option>';
      if (!level) { sectionSel.disabled = true; return; }
      sectionSel.disabled = false;
      sectionSel.innerHTML += level.sections.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    });
    return { levelSel, sectionSel, getValue: () => ({ gradeLevel: levelSel.value, section: sectionSel.value, grade: classLabel(levelSel.value, sectionSel.value) }) };
  }

  window.BLSClassLevels = {
    CLASS_LEVELS,
    STAGES,
    levelsForStage,
    classLabel,
    mountClassPicker,
    isKgStageAdminUser,
    levelsForUser,
  };
})();
