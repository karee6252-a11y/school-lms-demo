/* Bristol — class level + section taxonomy (mirrors backend) */
(function () {
  const CLASS_LEVELS = [
    { id: 'pre-kg', label: 'Pre-KG', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }, { id: '1c', label: '1c' }] },
    { id: 'kg-1', label: 'KG 1', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }] },
    { id: 'kg-2', label: 'KG 2', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }] },
    { id: 'grade-1', label: 'Grade 1', sections: [{ id: '1a', label: '1a' }, { id: '1b', label: '1b' }, { id: '1c', label: '1c' }, { id: '1d', label: '1d' }] },
    { id: 'grade-2', label: 'Grade 2', sections: [{ id: '2a', label: '2a' }, { id: '2b', label: '2b' }, { id: '2c', label: '2c' }, { id: '2d', label: '2d' }] },
    { id: 'grade-3', label: 'Grade 3', sections: [{ id: '3a', label: '3a' }, { id: '3b', label: '3b' }, { id: '3c', label: '3c' }, { id: '3d', label: '3d' }] },
    { id: 'grade-4', label: 'Grade 4', sections: [{ id: '4a', label: '4a' }, { id: '4b', label: '4b' }, { id: '4c', label: '4c' }, { id: '4d', label: '4d' }] },
    { id: 'grade-5', label: 'Grade 5', sections: [{ id: '5a', label: '5a' }, { id: '5b', label: '5b' }, { id: '5c', label: '5c' }] },
    { id: 'grade-6', label: 'Grade 6', sections: [{ id: '6a', label: '6a' }, { id: '6b', label: '6b' }] },
    { id: 'prep-1', label: 'Prep 1', sections: [{ id: '1a', label: '1a' }] },
    { id: 'prep-2', label: 'Prep 2', sections: [{ id: '2a', label: '2a' }, { id: '2b', label: '2b' }] },
    { id: 'prep-3', label: 'Prep 3', sections: [{ id: '3a', label: '3a' }] },
  ];

  function classLabel(levelId, sectionId) {
    const level = CLASS_LEVELS.find((l) => l.id === levelId);
    if (!level) return '';
    const section = level.sections.find((s) => s.id === sectionId);
    return section ? `${level.label} — ${section.label}` : level.label;
  }

  /** Mount cascading grade + section selects inside a container */
  function mountClassPicker(container, { levelId = 'class-level', sectionId = 'class-section', required = true } = {}) {
    if (!container) return;
    container.innerHTML = `
      <div class="form-row">
        <div class="form-group"><label>Grade Level — المرحلة *</label>
          <select class="form-control" id="${levelId}" ${required ? 'required' : ''}>
            <option value="">— Select grade —</option>
            ${CLASS_LEVELS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('')}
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
      const level = CLASS_LEVELS.find((l) => l.id === levelSel.value);
      sectionSel.innerHTML = '<option value="">— Select section —</option>';
      if (!level) { sectionSel.disabled = true; return; }
      sectionSel.disabled = false;
      sectionSel.innerHTML += level.sections.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    });
    return { levelSel, sectionSel, getValue: () => ({ gradeLevel: levelSel.value, section: sectionSel.value, grade: classLabel(levelSel.value, sectionSel.value) }) };
  }

  window.BLSClassLevels = { CLASS_LEVELS, classLabel, mountClassPicker };
})();
