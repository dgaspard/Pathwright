export default {
  paths: ['features/**/*.feature'],
  import: ['step-definitions/**/*.ts'],
  tags: 'not @wip',
  format: ['progress-bar', 'summary'],
};
