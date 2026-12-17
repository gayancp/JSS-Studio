import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarDays } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';

export default function LeavePoliciesPage() {
    return (
        <div>
            <PageHeader
                title="Leave Policies"
                description="Leave policy setup"
                actions={<Link to="/policy-management"><Button variant="outline"><ArrowLeft size={16} className="mr-1.5" />Policy Management</Button></Link>}
            />
            <Card>
                <div className="flex flex-col items-center px-6 py-14 text-center">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                        <CalendarDays size={26} />
                    </span>
                    <h2 className="text-lg font-semibold text-gray-900">Leave policies</h2>
                    <p className="mt-2 max-w-md text-sm text-gray-500">
                        Leave policy configuration is not available yet. You can continue reviewing and processing employee leave requests.
                    </p>
                    <Link to="/leaves" className="mt-5">
                        <Button variant="primary">Go to Leave Requests</Button>
                    </Link>
                </div>
            </Card>
        </div>
    );
}
