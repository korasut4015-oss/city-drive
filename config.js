// Where shared checkpoint reports are kept: a Firebase project. These two values are public by design; firestore.rules is what protects the data.
// Leave them empty and the report button stays hidden.
const REPORTS = { project: '', key: '', host: 'https://firestore.googleapis.com' };
