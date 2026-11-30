export {};

const RESOURCE_ROLES = {
  appointments: ['administrador', 'recepcion', 'odontologo'],
  patients: ['administrador', 'recepcion', 'odontologo'],
  users: ['administrador'],
  dentists: ['administrador', 'recepcion', 'usuario'],
  treatments: ['administrador', 'recepcion', 'odontologo'],
  catalog: ['administrador', 'odontologo'],
  payments: ['administrador', 'recepcion'],
  clinicalRecords: ['odontologo'],
  absences: ['administrador', 'recepcion', 'odontologo'],
};

function visibleResourcesForRole(resources, role) {
  return resources.filter((resource) => (RESOURCE_ROLES[resource] || []).includes(role));
}

function resourcesForRole(role) {
  return Object.entries(RESOURCE_ROLES)
    .filter(([, roles]) => roles.includes(role))
    .map(([resource]) => resource);
}

module.exports = { visibleResourcesForRole, resourcesForRole };
